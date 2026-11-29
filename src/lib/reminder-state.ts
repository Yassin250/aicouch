/**
 * Reminder state — one rule, used by every surface.
 *
 * The planner timeline, the dashboard cards and the automated tests all read
 * their labels from here so a reminder can never say "Upcoming" in one place
 * and "Due now" in another.
 *
 * Pure functions only: no React, no DOM, no database. Everything takes a
 * `now` argument so the behaviour is testable without waiting for a clock.
 */

/** The parts of a study activity the reminder state depends on. */
export type ReminderStateInput = {
  /** Stable identifier, used for per-device delivery de-duplication. */
  id?: string;
  /** ISO timestamp of the scheduled study time. */
  scheduledFor: string | Date;
  /** PENDING | DONE | SKIPPED */
  status: string;
  reminderEnabled?: boolean | null;
  /** ISO timestamp the reminder is due. */
  reminderAt?: string | null;
  reminderNotified?: boolean | null;
  /** When the reminder last reached the student by any channel. */
  reminderLastNotifiedAt?: string | Date | null;
  /** True while the study timer is running on this session. */
  timerRunning?: boolean | null;
  /** Minutes already banked by the timer for this session. */
  actualMinutes?: number | null;
};

export type ReminderCardState = "UPCOMING" | "DUE_NOW" | "COMPLETED";

export type ReminderStatus = {
  /** Which section the card belongs in. */
  card: ReminderCardState;
  /** Short label rendered on the card. */
  label: "Upcoming" | "Due now" | "Completed";
  /** True when the reminder time has arrived. Drives the live notification. */
  reminderDue: boolean;
  /** True when the reminder fired and the server has recorded delivery. */
  reminderFired: boolean;
  /** How late the reminder is, in minutes (0 when not late). */
  minutesLate: number;
  /**
   * True once the student has acted on the reminder: the session is being
   * timed right now, or the timer has banked time for it. A reminder that was
   * acted on is no longer something to be interrupted for.
   */
  reminderHandled: boolean;
};

function toTime(value: string | Date | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const time = (value instanceof Date ? value : new Date(value)).getTime();
  return Number.isNaN(time) ? null : time;
}

/**
 * Decides the state of one activity card.
 *
 * Order matters and encodes the product rule:
 *  1. A completed session is Completed, whatever its reminder says.
 *  2. A reminder whose time has arrived is Due now — this is checked before
 *     the scheduled time, because the reminder is what the student asked to
 *     be interrupted for. It stays Due now after delivery (the card keeps a
 *     "reminder fired" marker) until the session is completed.
 *  3. Otherwise the scheduled time decides Upcoming vs Due now.
 *
 * Being due and having been acted on are separate: `reminderDue` stays true
 * (so the card is never silently moved back to Upcoming) while
 * `reminderHandled` says the student already started or studied it, which is
 * what stops a banner being raised for a session already on the timer.
 */
export function getReminderStatus(
  activity: ReminderStateInput,
  now: Date,
): ReminderStatus {
  const nowMs = now.getTime();
  const scheduledMs = toTime(activity.scheduledFor);
  const reminderMs =
    activity.reminderEnabled && activity.reminderAt
      ? toTime(activity.reminderAt)
      : null;

  const reminderDue = reminderMs !== null && reminderMs <= nowMs;
  const reminderFired = reminderDue && Boolean(activity.reminderNotified);
  const reminderHandled =
    Boolean(activity.timerRunning) || (activity.actualMinutes ?? 0) > 0;
  const minutesLate =
    reminderDue && reminderMs !== null
      ? Math.floor((nowMs - reminderMs) / 60_000)
      : 0;

  if (activity.status === "DONE") {
    return {
      card: "COMPLETED",
      label: "Completed",
      reminderDue: false,
      reminderFired,
      minutesLate: 0,
      reminderHandled,
    };
  }

  const scheduledDue = scheduledMs !== null && scheduledMs <= nowMs;

  if (reminderDue || scheduledDue) {
    return {
      card: "DUE_NOW",
      label: "Due now",
      reminderDue,
      reminderFired,
      minutesLate,
      reminderHandled,
    };
  }

  return {
    card: "UPCOMING",
    label: "Upcoming",
    reminderDue: false,
    reminderFired: false,
    minutesLate: 0,
    reminderHandled,
  };
}

/** Group activities into the three timeline sections, each sorted by time. */
export function groupByReminderState<T extends ReminderStateInput>(
  activities: T[],
  now: Date,
): { upcoming: T[]; dueNow: T[]; completed: T[] } {
  const upcoming: T[] = [];
  const dueNow: T[] = [];
  const completed: T[] = [];

  for (const activity of activities) {
    const { card } = getReminderStatus(activity, now);
    if (card === "COMPLETED") completed.push(activity);
    else if (card === "DUE_NOW") dueNow.push(activity);
    else upcoming.push(activity);
  }

  const byScheduled = (a: T, b: T) =>
    (toTime(a.scheduledFor) ?? 0) - (toTime(b.scheduledFor) ?? 0);

  return {
    upcoming: upcoming.sort(byScheduled),
    dueNow: dueNow.sort(byScheduled),
    completed: completed.sort(byScheduled),
  };
}

/**
 * Next moment at which a card's state will change on its own, or null when
 * nothing is pending. Used to schedule an exact re-fetch instead of polling
 * blindly, so a card flips to Due now the instant the time arrives.
 */
export function nextTransitionAt(
  activities: ReminderStateInput[],
  now: Date,
): Date | null {
  const nowMs = now.getTime();
  let next: number | null = null;

  for (const activity of activities) {
    if (activity.status === "DONE") continue;

    const candidates = [
      toTime(activity.scheduledFor),
      activity.reminderEnabled ? toTime(activity.reminderAt) : null,
    ];

    for (const time of candidates) {
      if (time !== null && time > nowMs && (next === null || time < next)) {
        next = time;
      }
    }
  }

  return next === null ? null : new Date(next);
}

/**
 * How long a device keeps retrying a reminder that it could not render.
 *
 * Reminders are not one-shot: a browser that refuses to show a notification
 * (permission never granted) would otherwise be told about the same session on
 * every poll, forever. After this window the in-page fallback owns it.
 */
const DEVICE_RETRY_WINDOW_MS = 10 * 60_000;

/**
 * Counts the reminders that are currently waiting to be shown to this device.
 *
 * A reminder qualifies when it is enabled, due within the retry window, not
 * completed, not already shown on this device, and not delivered to the push
 * service more than a couple of minutes ago (a push already shows it once).
 *
 * A reminder the student has already acted on (the timer is running, or time
 * has been banked) is never raised again: an alert that keeps firing for a
 * session already being studied trains the student to ignore alerts.
 */
export function pendingRemindersForDevice<T extends ReminderStateInput>(
  activities: T[],
  deliveredIds: Iterable<string>,
  now: Date,
): T[] {
  const delivered = new Set(deliveredIds);
  const nowMs = now.getTime();

  return activities.filter((activity) => {
    const { card, reminderDue, reminderHandled } = getReminderStatus(
      activity,
      now,
    );
    if (card !== "DUE_NOW" || !reminderDue) return false;
    if (activity.status === "DONE" || !activity.reminderEnabled) return false;
    if (reminderHandled) return false;

    if (activity.id && delivered.has(activity.id)) return false;

    const reminderMs = toTime(activity.reminderAt);
    if (reminderMs === null) return false;
    if (nowMs - reminderMs > DEVICE_RETRY_WINDOW_MS) return false;

    // Already pushed to this student's devices: the banner is already there.
    const pushedAt = toTime(activity.reminderLastNotifiedAt);
    if (activity.reminderNotified && pushedAt !== null) {
      if (nowMs - pushedAt < DEVICE_RETRY_WINDOW_MS) return false;
    }

    return true;
  });
}
