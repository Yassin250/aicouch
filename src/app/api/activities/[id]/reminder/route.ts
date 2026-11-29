import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  enabled: z.boolean().optional(),
  reminderAt: z
    .string()
    .datetime({ offset: true })
    .optional()
    .nullable(),
  /**
   * Planned study duration for this session, in minutes. It is an intention,
   * never study time: the timer measures what was actually studied.
   */
  durationMinutes: z.number().int().min(5).max(600).optional(),
});

function parseReminderAt(value: string | null | undefined) {
  if (value === undefined || value === null) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireApiUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const { id } = await params;

  const activity = await db.studyActivity.findFirst({
    where: { id, plan: { studentId: user.id } },
  });

  if (!activity) {
    return NextResponse.json({ error: "Activity not found." }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reminder." }, { status: 400 });
  }

  const { enabled, reminderAt, durationMinutes } = parsed.data;

  if (enabled === true) {
    const due = parseReminderAt(reminderAt);
    if (!due) {
      return NextResponse.json(
        { error: "A reminder date and time is required." },
        { status: 400 },
      );
    }

    await db.studyActivity.update({
      where: { id },
      data: {
        reminderEnabled: true,
        reminderAt: due,
        reminderNotified: false,
        reminderClaimedAt: null,
        ...(durationMinutes !== undefined ? { durationMinutes } : {}),
      },
    });

    return NextResponse.json({
      ok: true,
      reminderEnabled: true,
      reminderAt: due,
      durationMinutes: durationMinutes ?? null,
    });
  }

  return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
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

  const activity = await db.studyActivity.findFirst({
    where: { id, plan: { studentId: user.id } },
    select: { reminderAt: true, reminderEnabled: true },
  });

  if (!activity) {
    return NextResponse.json({ error: "Activity not found." }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reminder." }, { status: 400 });
  }

  const { enabled, reminderAt, durationMinutes } = parsed.data;
  const data: {
    reminderEnabled?: boolean;
    reminderAt: Date | null;
    reminderNotified?: boolean;
    reminderClaimedAt?: Date | null;
    durationMinutes?: number;
  } = { reminderAt: activity.reminderAt ?? null };

  // The planned duration is independent of the reminder: the student can set
  // how long the session is meant to take whether or not they are reminded.
  if (durationMinutes !== undefined) {
    data.durationMinutes = durationMinutes;
  }

  if (enabled !== undefined) {
    data.reminderEnabled = enabled;
    if (enabled === false) {
      data.reminderAt = null;
      data.reminderNotified = false;
      data.reminderClaimedAt = null;
    }
  }

  if (reminderAt !== undefined) {
    const next = parseReminderAt(reminderAt);
    data.reminderAt = next ?? null;
    if (next) {
      data.reminderNotified = false;
      data.reminderClaimedAt = null;
    }
  }

  // Delivered state is only ever written by the delivery code itself
  // (src/lib/push.ts). A client cannot declare a reminder "notified": doing so
  // would silently drop it, which is exactly how reminders went missing when
  // the open tab marked them before the browser had shown anything.

  await db.studyActivity.update({ where: { id }, data });

  const updated = await db.studyActivity.findUnique({
    where: { id },
    select: {
      reminderEnabled: true,
      reminderAt: true,
      reminderNotified: true,
      durationMinutes: true,
    },
  });

  return NextResponse.json({
    ok: true,
    reminderEnabled: updated?.reminderEnabled ?? false,
    reminderAt: updated?.reminderAt ?? null,
    reminderNotified: updated?.reminderNotified ?? false,
    durationMinutes: updated?.durationMinutes ?? null,
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireApiUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const { id } = await params;

  const activity = await db.studyActivity.findFirst({
    where: { id, plan: { studentId: user.id } },
  });

  if (!activity) {
    return NextResponse.json({ error: "Activity not found." }, { status: 404 });
  }

  await db.studyActivity.update({
    where: { id },
    data: {
      reminderEnabled: false,
      reminderAt: null,
      reminderNotified: false,
      reminderClaimedAt: null,
    },
  });

  return NextResponse.json({ ok: true });
}
