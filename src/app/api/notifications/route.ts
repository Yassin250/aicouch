import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { pendingRemindersForDevice } from "@/lib/reminder-state";
import { acknowledgeDeviceReminder, deliveredIdsForEndpoint } from "@/lib/push";
import { raiseDueNotifications } from "@/lib/notification-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENDPOINT_PATTERN = /^[A-Za-z0-9:_\-./=+]{8,512}$/;

/**
 * What the open tab needs to decide which reminders to show right now.
 *
 * `GET  /api/notifications?endpoint=…` → reminders due and not yet shown here
 * `POST /api/notifications`             → "this device showed it", plus the
 *                                          refreshed list
 *
 * The client only acknowledges after the browser accepted the notification,
 * so a failed display is retried on the next tick instead of being lost.
 */
async function loadForDevice(userId: string, endpoint: string | null) {
  const now = new Date();

  const [activities, deliveredIds] = await Promise.all([
    db.studyActivity.findMany({
      where: { plan: { studentId: userId } },
      select: {
        id: true,
        title: true,
        scheduledFor: true,
        durationMinutes: true,
        status: true,
        reminderEnabled: true,
        reminderAt: true,
        reminderNotified: true,
        reminderLastNotifiedAt: true,
        timerRunning: true,
        actualMinutes: true,
      },
      orderBy: { scheduledFor: "asc" },
    }),
    endpoint ? deliveredIdsForEndpoint(userId, endpoint) : Promise.resolve([]),
  ]);

  const pending = pendingRemindersForDevice(
    activities.map((activity) => ({
      ...activity,
      scheduledFor: activity.scheduledFor.toISOString(),
      reminderAt: activity.reminderAt?.toISOString() ?? null,
      reminderLastNotifiedAt:
        activity.reminderLastNotifiedAt?.toISOString() ?? null,
    })),
    deliveredIds,
    now,
  );

  return {
    now: now.toISOString(),
    deliveredIds,
    pending: pending.map((activity) => ({
      id: activity.id,
      title: activity.title,
      reminderAt: activity.reminderAt,
      // The planned duration travels with the reminder, so the notification can
      // offer "start studying" for the session as it was planned without a
      // second request to look it up.
      durationMinutes: activity.durationMinutes,
    })),
  };
}

function readEndpoint(value: string | null): string | null {
  if (!value) return null;
  return ENDPOINT_PATTERN.test(value) ? value : null;
}

export async function GET(request: Request) {
  const user = await requireApiUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const endpoint = readEndpoint(
    new URL(request.url).searchParams.get("endpoint"),
  );

  // This poll already runs on every signed-in page every 15 seconds, so it is
  // also where an in-app notification is raised: the bell in the top bar then
  // fills even on a page that does not poll the notification centre itself.
  // Raising is idempotent, so overlapping polls still produce one notification.
  await raiseDueNotifications(user.id).catch(() => 0);

  return NextResponse.json(await loadForDevice(user.id, endpoint), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as
    | { activityId?: unknown; endpoint?: unknown }
    | null;

  const activityId =
    typeof body?.activityId === "string" ? body.activityId : null;
  const endpoint = typeof body?.endpoint === "string" ? readEndpoint(body.endpoint) : null;

  if (!activityId || !endpoint) {
    return NextResponse.json(
      { error: "activityId and a valid endpoint are required." },
      { status: 400 },
    );
  }

  const recorded = await acknowledgeDeviceReminder({
    activityId,
    studentId: user.id,
    endpoint,
  });

  if (!recorded) {
    return NextResponse.json(
      { error: "Reminder not found." },
      { status: 404 },
    );
  }

  return NextResponse.json(await loadForDevice(user.id, endpoint), {
    headers: { "Cache-Control": "no-store" },
  });
}
