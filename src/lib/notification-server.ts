import "server-only";

import { db } from "./db";
import {
  NOTIFICATION_LIST_LIMIT,
  NOTIFICATION_WINDOW_MS,
  notificationForActivity,
  type NotificationDraft,
  type NotificationItem,
} from "./notification-centre";

/**
 * The in-app notification centre, server side.
 *
 * Two rules hold this together:
 *  1. **Every read is scoped to one student.** There is no query here that can
 *     return another student's notification: `studentId` is always in the
 *     `where`, and every write goes through a session that was read with the
 *     same predicate.
 *  2. **Raising is idempotent.** Rows are inserted with `createMany` and
 *     `skipDuplicates`, and the schema has a unique key on
 *     `(activityId, kind)`. So the open tab polling twice, or the Web Push
 *     scheduler and the open tab both processing the same reminder, still
 *     leaves exactly one notification.
 */

/** Turn every currently-due reminder into an in-app notification. */
export async function raiseDueNotifications(studentId: string): Promise<number> {
  const now = new Date();

  const activities = await db.studyActivity.findMany({
    where: {
      plan: { studentId },
      status: { notIn: ["DONE", "SKIPPED"] },
      reminderEnabled: true,
      // Only reminders that have actually arrived, and are recent enough to be
      // worth raising. Filtered in SQL as well as in the rule, so the poll is
      // one cheap indexed query.
      reminderAt: {
        lte: now,
        gte: new Date(now.getTime() - NOTIFICATION_WINDOW_MS),
      },
    },
    select: {
      id: true,
      title: true,
      scheduledFor: true,
      durationMinutes: true,
      status: true,
      reminderEnabled: true,
      reminderAt: true,
      reminderNotified: true,
      timerRunning: true,
      actualMinutes: true,
      plan: { select: { studentId: true, course: { select: { code: true } } } },
    },
    orderBy: { reminderAt: "asc" },
  });

  if (activities.length === 0) return 0;

  const drafts: NotificationDraft[] = [];
  for (const activity of activities) {
    const draft = notificationForActivity(
      {
        ...activity,
        studentId: activity.plan.studentId,
        courseCode: activity.plan.course?.code ?? null,
        scheduledFor: activity.scheduledFor.toISOString(),
        reminderAt: activity.reminderAt?.toISOString() ?? null,
      },
      now,
    );
    if (draft) drafts.push(draft);
  }

  if (drafts.length === 0) return 0;

  // `skipDuplicates` against the (activityId, kind) unique key is what makes
  // this safe to call on every poll from every open tab.
  const { count } = await db.notification.createMany({
    data: drafts,
    skipDuplicates: true,
  });

  return count;
}

function toItem(row: {
  id: string;
  title: string;
  body: string;
  href: string | null;
  activityId: string | null;
  readAt: Date | null;
  createdAt: Date;
}): NotificationItem {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    href: row.href,
    activityId: row.activityId,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** The signed-in student's notifications, newest first, plus the unread count. */
export async function loadNotificationCentre(studentId: string): Promise<{
  unread: number;
  items: NotificationItem[];
}> {
  const [rows, unread] = await Promise.all([
    db.notification.findMany({
      where: { studentId },
      orderBy: { createdAt: "desc" },
      take: NOTIFICATION_LIST_LIMIT,
      select: {
        id: true,
        title: true,
        body: true,
        href: true,
        activityId: true,
        readAt: true,
        createdAt: true,
      },
    }),
    db.notification.count({ where: { studentId, readAt: null } }),
  ]);

  return { unread, items: rows.map(toItem) };
}

/**
 * Mark one notification as read.
 *
 * `studentId` is part of the predicate, so a notification id belonging to
 * another student simply matches nothing and reports `false`.
 */
export async function markNotificationRead(
  studentId: string,
  notificationId: string,
): Promise<boolean> {
  const { count } = await db.notification.updateMany({
    // `readAt: null` means an already-read notification is left alone, so the
    // first read time is kept instead of being moved on every click.
    where: { id: notificationId, studentId, readAt: null },
    data: { readAt: new Date() },
  });

  if (count === 1) return true;

  // updateMany reports 0 both for "not yours" and for "already read"; only the
  // first should look like a failure to the caller.
  const exists = await db.notification.count({
    where: { id: notificationId, studentId },
  });
  return exists === 1;
}

/** Mark every unread notification of this student as read. */
export async function markAllNotificationsRead(studentId: string): Promise<number> {
  const { count } = await db.notification.updateMany({
    where: { studentId, readAt: null },
    data: { readAt: new Date() },
  });
  return count;
}
