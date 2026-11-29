/**
 * In-app notification centre — the rules, in one pure place.
 *
 * The bell in the top bar, the API that raises and reads notifications, and the
 * automated tests all read their behaviour from here, so a reminder cannot be
 * "due" for the planner and "not due" for the bell.
 *
 * Pure functions only: no React, no DOM, no database. Everything takes a `now`
 * argument so the behaviour is testable without waiting for a clock.
 */

import { getReminderStatus, type ReminderStateInput } from "@/lib/reminder-state";

/** The only kind of notification this feature raises. */
export const STUDY_REMINDER_KIND = "STUDY_REMINDER";

/**
 * How old a reminder may be and still be turned into a notification.
 *
 * Deliberately the same window the browser notifier uses, so a student who was
 * away overnight is not handed a stack of notifications for sessions from last
 * week — the planner is the place to see those.
 */
export const NOTIFICATION_WINDOW_MS = 6 * 60 * 60_000;

/** How many notifications the bell keeps and the API returns. */
export const NOTIFICATION_LIST_LIMIT = 20;

/** The parts of a study activity a notification depends on. */
export type NotificationCandidate = ReminderStateInput & {
  id: string;
  title: string;
  /** The student the session belongs to. */
  studentId: string;
  durationMinutes?: number | null;
  courseCode?: string | null;
};

/** What a due reminder turns into. */
export type NotificationDraft = {
  studentId: string;
  kind: string;
  activityId: string;
  title: string;
  body: string;
  href: string;
};

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

/** "14:30" in the student's own clock. */
export function formatReminderTime(value: string | Date | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * The message shown in the notification list.
 *
 * Built from what the session already holds — subject (the activity title),
 * topic (the course code when the session has one), scheduled time and planned
 * duration. Nothing is invented: a part with no value is simply left out.
 */
export function buildNotificationBody(activity: NotificationCandidate): string {
  const time = formatReminderTime(activity.scheduledFor);
  const parts: string[] = [];

  if (activity.courseCode) parts.push(activity.courseCode);
  if (time) parts.push(`scheduled for ${time}`);

  const planned = activity.durationMinutes ?? 0;
  if (planned > 0) parts.push(`${planned} min planned`);

  return parts.length > 0
    ? `${parts.join(" · ")}.`
    : "Your scheduled study session is due now.";
}

/**
 * Turns one activity into the notification it should have, or null.
 *
 * This is the whole "when does a notification exist" rule:
 *  - the reminder must be enabled and its time must have arrived;
 *  - a completed or skipped session raises nothing;
 *  - a reminder the student already acted on (the timer is running, or time has
 *    been banked) raises nothing — they are already studying it;
 *  - a reminder older than the window raises nothing.
 *
 * It never depends on `reminderNotified` or on any per-device record, so the
 * bell works even when the browser refused to show a system notification, and
 * turning the browser notification off does not turn the bell off.
 */
export function notificationForActivity(
  activity: NotificationCandidate,
  now: Date,
): NotificationDraft | null {
  if (activity.status === "DONE" || activity.status === "SKIPPED") return null;

  const status = getReminderStatus(activity, now);
  if (!status.reminderDue) return null;
  if (status.reminderHandled) return null;

  const dueMs = new Date(activity.reminderAt ?? "").getTime();
  if (Number.isNaN(dueMs)) return null;
  if (now.getTime() - dueMs > NOTIFICATION_WINDOW_MS) return null;

  return {
    studentId: activity.studentId,
    kind: STUDY_REMINDER_KIND,
    activityId: activity.id,
    title: activity.title,
    body: buildNotificationBody(activity),
    // The planner opens on this session with its existing timer available; the
    // same `?start=` parameter the browser notification uses starts it.
    href: `/planner?start=${encodeURIComponent(activity.id)}`,
  };
}

/** The shape the API returns to the bell. */
export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  href: string | null;
  activityId: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationCentre = {
  /** Unread count for the signed-in student only. */
  unread: number;
  items: NotificationItem[];
};

/** Count of unread items. Kept separate so the badge can be cheap. */
export function countUnread(items: { readAt: string | null }[]): number {
  return items.reduce((total, item) => (item.readAt ? total : total + 1), 0);
}
