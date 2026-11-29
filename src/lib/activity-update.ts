/**
 * The one place that turns a timer/reminder intent into a database update.
 *
 * The PATCH route and the "Start studying" route both call this, so a session
 * cannot be started from the planner widget in one way and from a reminder
 * card in another. It is pure (no Prisma, no clock of its own) so the rules can
 * be tested without a browser or a database.
 *
 * Two invariants the whole feature depends on:
 *  1. `actualMinutes` is only ever derived from timestamps the server already
 *     holds, never from an absolute number the browser sends.
 *  2. A run that is already in progress is left alone by `start`, so starting
 *     twice (a double click, a second tab, Start studying on a reminder for a
 *     session already being timed) cannot reset or inflate the time.
 */

import { minutesBetween, stopRun } from "@/lib/study-timer";

/** The activity fields every timer decision needs. */
export type TimerRow = {
  id: string;
  status: string;
  actualMinutes: number;
  startedAt: Date | null;
  timerRunning: boolean;
};

/** What the caller asks for. Absent keys mean "leave this alone". */
export type ActivityIntent = {
  status?: string;
  /** Start a run. Ignored when one is already running, and on a DONE session. */
  start?: boolean;
  /** Stop a run and bank the elapsed time. A no-op when nothing is running. */
  stop?: boolean;
  /**
   * Optional floor for `stop`: the total the timer was displaying. Only ever
   * rounds **up** to what the timestamps justify.
   */
  knownMinutes?: number;
};

export type ActivityUpdate = {
  data: {
    status?: string;
    actualMinutes: number;
    startedAt: Date | null;
    timerRunning: boolean;
    completedAt?: Date | null;
    reminderEnabled?: boolean;
    reminderClaimedAt?: Date | null;
  };
  /** True when this update moved time into `actualMinutes`. */
  banked: boolean;
  /** True when this request is the one that started a run. */
  started: boolean;
};

export function buildActivityUpdate(
  activity: TimerRow,
  intent: ActivityIntent,
  now: Date,
): ActivityUpdate {
  const { status, start, stop, knownMinutes } = intent;
  const nowMs = now.getTime();

  // Start from what the database holds, and only ever add to it. Every branch
  // below computes `actualMinutes` from this base, so no request can wipe a
  // banked total back to zero.
  const data: ActivityUpdate["data"] = {
    actualMinutes: activity.actualMinutes,
    startedAt: activity.startedAt,
    timerRunning: activity.timerRunning,
  };

  let banked = false;
  let started = false;

  if (start === true && activity.status !== "DONE") {
    if (!activity.timerRunning || activity.startedAt === null) {
      // First start, or start after a pause: keep the total, restart the clock.
      data.timerRunning = true;
      data.startedAt = now;
      started = true;
    }
    // Already running: leave it alone. Starting twice must not reset the
    // elapsed time the student has already put in.
  }

  if (stop === true && activity.timerRunning && activity.startedAt !== null) {
    const computed = stopRun({
      recordedMinutes: activity.actualMinutes,
      startedAtMs: activity.startedAt.getTime(),
      nowMs,
    });

    // `knownMinutes` is the total the timer was displaying. Accept it only
    // when it is ahead of the server's own arithmetic, and never beyond what
    // the timestamps could justify.
    const ceiling =
      activity.actualMinutes +
      minutesBetween(activity.startedAt.getTime(), nowMs) +
      1;
    const used = Math.min(Math.max(knownMinutes ?? 0, computed.actualMinutes), ceiling);

    data.actualMinutes = used;
    data.timerRunning = false;
    data.startedAt = null;
    banked = used > activity.actualMinutes;
  }

  if (status !== undefined) {
    data.status = status;
    data.completedAt = status === "DONE" ? now : null;

    if (status === "DONE") {
      // Completing a running session banks whatever it earned; completing an
      // idle one keeps the total it already had. Either way the timer stops
      // and the reminder is retired, so nothing can notify a finished session.
      if (activity.timerRunning && activity.startedAt !== null) {
        const computed = stopRun({
          recordedMinutes: activity.actualMinutes,
          startedAtMs: activity.startedAt.getTime(),
          nowMs,
          // A session completed a second after starting should not bank a
          // minute: the student clicked "done", they did not study it.
          clampMs: true,
        });
        data.actualMinutes = Math.max(data.actualMinutes, computed.actualMinutes);
        banked = data.actualMinutes > activity.actualMinutes;
      }
      data.timerRunning = false;
      data.startedAt = null;
      data.reminderEnabled = false;
      data.reminderClaimedAt = null;
      started = false;
    }

    if (status !== "DONE" && activity.status === "DONE") {
      // Re-opening a completed session leaves the banked time intact. It is
      // real study that happened; un-ticking the box does not delete it.
      data.completedAt = null;
    }
  }

  return { data, banked, started };
}

/** The fields the client and the API agree on after an update. */
export type ActivitySnapshot = {
  id: string;
  status: string;
  actualMinutes: number;
  startedAt: Date | null;
  timerRunning: boolean;
  completedAt: Date | null;
  reminderEnabled: boolean;
  reminderAt: Date | null;
  reminderNotified: boolean;
  /** The planned duration — what the student intends, never what they studied. */
  durationMinutes: number;
};

export type ActivityResponse = {
  ok: true;
  /** False when another request won the race; the payload is still authoritative. */
  applied: boolean;
  banked: boolean;
  /** True when this request started the run. */
  started: boolean;
  /** True when a run was already in progress and this request left it running. */
  alreadyRunning: boolean;
  activity: Omit<ActivitySnapshot, "startedAt" | "reminderAt"> & {
    startedAt: string | null;
    reminderAt: string | null;
  };
};

/** Serialise a snapshot for the wire (dates as ISO strings). */
export function toActivityResponse(
  snapshot: ActivitySnapshot,
  flags: { applied: boolean; banked: boolean; started: boolean; alreadyRunning: boolean },
): ActivityResponse {
  return {
    ok: true,
    applied: flags.applied,
    banked: flags.banked,
    started: flags.started,
    alreadyRunning: flags.alreadyRunning,
    activity: {
      ...snapshot,
      startedAt: snapshot.startedAt?.toISOString() ?? null,
      reminderAt: snapshot.reminderAt?.toISOString() ?? null,
    },
  };
}
