import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import {
  buildActivityUpdate,
  toActivityResponse,
  type ActivitySnapshot,
} from "@/lib/activity-update";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Timer fields are **intent**, not totals.
 *
 * The client says "I am starting / stopping / completing this session"; the
 * server works out what that means for `actualMinutes` using the timestamps it
 * already holds. It deliberately does not accept an absolute `actualMinutes`
 * from the browser, because that is the value that used to be lost, and a
 * client-computed total can be stale (a second tab) or replayed (a retried
 * request) in ways that either undercount or double-count.
 *
 * The rules themselves live in `src/lib/activity-update.ts`, shared with the
 * "Start studying" route so both entry points behave identically.
 */
const schema = z.object({
  status: z.enum(["PENDING", "DONE", "SKIPPED"]).optional(),
  /** Start a run. Ignored when one is already running — start is idempotent. */
  start: z.boolean().optional(),
  /**
   * Stop a run and bank the elapsed time. A no-op when nothing is running, so a
   * double click or a refresh-time stop cannot add time twice.
   */
  stop: z.boolean().optional(),
  /**
   * Optional floor for `stop`. The timer sends the total it has *displayed* so a
   * student who saw "12m" does not end up with 11 because their clock was a
   * second ahead. It can only ever round **up** to what the timestamps say.
   */
  knownMinutes: z.number().int().min(0).max(24 * 60).optional(),
});

type ResponseActivity = ActivitySnapshot;

function responseHeaders() {
  return { "Cache-Control": "no-store, must-revalidate" };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireApiUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }

  const result = await db.$transaction(async (tx) => {
    const activity = await tx.studyActivity.findFirst({
      where: { id, plan: { studentId: user.id } },
      select: {
        id: true,
        status: true,
        actualMinutes: true,
        startedAt: true,
        timerRunning: true,
      },
    });

    if (!activity) return null;

    // Start from what the database holds, and only ever add to it. The rules
    // are in `buildActivityUpdate`, so the "Start studying" route cannot drift
    // away from what this route does.
    const { data, banked, started } = buildActivityUpdate(
      activity,
      parsed.data,
      new Date(),
    );

    // `start` on a run that is already going is a no-op, not a restart. The
    // caller is told so, and the payload still carries the authoritative row.
    const alreadyRunning =
      parsed.data.start === true && !started && activity.status !== "DONE";

    // Guard the write on the row we read, so two concurrent requests (a double
    // click, a poll landing at the same moment) cannot both add time. The losing
    // request re-reads and returns the winner's value instead of overwriting it.
    const updated = await tx.studyActivity.updateMany({
      where: {
        id: activity.id,
        actualMinutes: activity.actualMinutes,
        timerRunning: activity.timerRunning,
        startedAt: activity.startedAt,
      },
      data,
    });

    const fresh: ResponseActivity | null = await tx.studyActivity.findUnique({
      where: { id: activity.id },
      select: {
        id: true,
        status: true,
        actualMinutes: true,
        startedAt: true,
        timerRunning: true,
        completedAt: true,
        reminderEnabled: true,
        reminderAt: true,
        reminderNotified: true,
        durationMinutes: true,
      },
    });

    return {
      updated: updated.count === 1,
      fresh,
      banked,
      started,
      alreadyRunning,
    };
  });

  if (!result || !result.fresh) {
    return NextResponse.json({ error: "Activity not found." }, { status: 404 });
  }

  return NextResponse.json(
    // `applied: false` means another request won the race; the activity
    // payload is still authoritative, so the client can just adopt it.
    toActivityResponse(result.fresh, {
      applied: result.updated,
      banked: result.banked,
      started: result.started,
      alreadyRunning: result.alreadyRunning,
    }),
    { headers: responseHeaders() },
  );
}
