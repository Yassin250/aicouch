import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { settleActivities } from "@/lib/study-activity-server";

export const runtime = "nodejs";
// Reminder state changes every second (a card becomes "Due now" the moment
// its time arrives) and timer totals change while a timer runs, so this must
// never be served from a cache.
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireApiUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const rows = await db.studyActivity.findMany({
    where: { plan: { studentId: user.id } },
    select: {
      id: true,
      title: true,
      scheduledFor: true,
      durationMinutes: true,
      status: true,
      reminderEnabled: true,
      reminderAt: true,
      reminderNotified: true,
      actualMinutes: true,
      timerRunning: true,
      startedAt: true,
      plan: { select: { id: true, title: true } },
    },
    orderBy: { scheduledFor: "asc" },
  });

  // A timer that was left running past the abandonment window is banked here,
  // so the value the page receives is the same one the dashboard aggregates.
  const activities = await settleActivities(rows, Date.now());

  const totalMinutes = activities.reduce(
    (sum, activity) => sum + (activity.actualMinutes ?? 0),
    0,
  );

  return NextResponse.json(
    {
      now: new Date().toISOString(),
      totalMinutes,
      activities: activities.map((activity) => ({
        ...activity,
        scheduledFor: activity.scheduledFor.toISOString(),
        reminderAt: activity.reminderAt?.toISOString() ?? null,
        startedAt: activity.startedAt?.toISOString() ?? null,
      })),
    },
    { headers: { "Cache-Control": "no-store, must-revalidate" } },
  );
}
