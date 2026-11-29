import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiUser } from "@/lib/auth";
import {
  loadNotificationCentre,
  markAllNotificationsRead,
  markNotificationRead,
  raiseDueNotifications,
} from "@/lib/notification-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The in-app notification centre.
 *
 * `GET  /api/notification-centre`               → raise anything newly due, then
 *                                                 return the list + unread count
 * `POST /api/notification-centre`               → `{ id }` marks one read,
 *                                                 `{ all: true }` marks all read;
 *                                                 both return the fresh list
 *
 * Every handler is scoped to the session's own student id — there is no way to
 * name another student in the request, so one student cannot read or change
 * another's notifications.
 *
 * The GET both raises and reads on purpose: the bell polls this one endpoint,
 * so detection and display can never disagree about what is due.
 */
const schema = z.union([
  z.object({ id: z.string().min(1).max(64) }),
  z.object({ all: z.literal(true) }),
]);

function noStore() {
  return { "Cache-Control": "no-store, must-revalidate" };
}

export async function GET() {
  const user = await requireApiUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  // A failure to raise must not blank the bell: the student still sees what was
  // already stored.
  await raiseDueNotifications(user.id).catch(() => 0);

  return NextResponse.json(await loadNotificationCentre(user.id), {
    headers: noStore(),
  });
}

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Send { id } or { all: true }." },
      { status: 400 },
    );
  }

  if ("all" in parsed.data) {
    await markAllNotificationsRead(user.id);
  } else {
    const ok = await markNotificationRead(user.id, parsed.data.id);
    if (!ok) {
      return NextResponse.json(
        { error: "Notification not found." },
        { status: 404 },
      );
    }
  }

  return NextResponse.json(await loadNotificationCentre(user.id), {
    headers: noStore(),
  });
}
