import { NextResponse } from "next/server";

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
 * `POST /api/activities/:id/start` — "Start studying" on a reminder or a
 * planner session.
 *
 * This is the same start the timer widget's play button sends, reached from a
 * second entry point, so there is one timer implementation and one record of
 * study time. It only records a start timestamp: study time is banked when the
 * student pauses or completes, from those timestamps.
 *
 * The rules it relies on (`buildActivityUpdate`):
 *  - a run that is already going is left running — starting again never resets
 *    the elapsed time, and never opens a second session for the same student;
 *  - a completed session is not restarted;
 *  - the ownership check is the same one every activity route uses.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireApiUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const { id } = await params;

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

    const { data, banked, started } = buildActivityUpdate(
      activity,
      { start: true },
      new Date(),
    );

    const alreadyRunning =
      !started && activity.status !== "DONE";

    // Same guarded write as the timer: only the request that read this exact
    // row may update it, so two tabs clicking at once cannot both start a run.
    const updated = await tx.studyActivity.updateMany({
      where: {
        id: activity.id,
        actualMinutes: activity.actualMinutes,
        timerRunning: activity.timerRunning,
        startedAt: activity.startedAt,
      },
      data,
    });

    const fresh: ActivitySnapshot | null = await tx.studyActivity.findUnique({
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
      applied: updated.count === 1,
      fresh,
      banked,
      started,
      alreadyRunning,
    };
  });

  if (!result || !result.fresh) {
    return NextResponse.json({ error: "Activity not found." }, { status: 404 });
  }

  if (result.fresh.status === "DONE" && !result.started) {
    // Nothing to start: the session is already finished and its time is banked.
    return NextResponse.json(
      toActivityResponse(result.fresh, {
        applied: result.applied,
        banked: false,
        started: false,
        alreadyRunning: false,
      }),
      { status: 409, headers: { "Cache-Control": "no-store, must-revalidate" } },
    );
  }

  return NextResponse.json(
    toActivityResponse(result.fresh, {
      applied: result.applied,
      banked: result.banked,
      started: result.started,
      alreadyRunning: result.alreadyRunning,
    }),
    { headers: { "Cache-Control": "no-store, must-revalidate" } },
  );
}
