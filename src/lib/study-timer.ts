/**
 * Study timer arithmetic.
 *
 * Every number that reaches the database is derived here, so the rules live in
 * one place and can be tested without a browser or a React tree.
 *
 * The invariant the whole feature depends on: **time is a function of
 * timestamps, never of how many times a 1-second interval happened to fire.**
 * A throttled background tab, a sleeping laptop, a missed tick and an early
 * tick all collapse to the same answer, because the answer is
 * `now - startedAt`.
 *
 * Timestamps are whole seconds. The timer UI reads `Date.now()` (milliseconds)
 * and rounds down to the second, so a client and the server truncating the same
 * instant cannot land on different seconds.
 */

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;

/** Floor a millisecond timestamp to whole seconds (epoch form). */
export function truncateToSecond(ms: number): number {
  return Math.floor(ms / MS_PER_SECOND) * MS_PER_SECOND;
}

/**
 * Seconds between two instants.
 *
 * Negative results are impossible in practice, but a clock that jumped
 * backwards (NTP correction, a client a few seconds behind the server) would
 * otherwise subtract time from the student's total, so it clamps at zero.
 */
export function secondsBetween(
  fromMs: number | null,
  toMs: number,
): number {
  if (fromMs === null || !Number.isFinite(fromMs)) return 0;
  const delta = truncateToSecond(toMs) - truncateToSecond(fromMs);
  return delta > 0 ? Math.floor(delta / MS_PER_SECOND) : 0;
}

/**
 * Minutes of a run in progress, rounded **down**.
 *
 * Rounding down matters for more than taste: it makes an immediate
 * start → pause and a double start → pause save exactly 0 instead of a
 * phantom minute, which is what "don't inflate my study time" means in
 * practice.
 */
export function minutesBetween(
  fromMs: number | null,
  toMs: number,
): number {
  if (fromMs === null || !Number.isFinite(fromMs)) return 0;
  const delta = truncateToSecond(toMs) - truncateToSecond(fromMs);
  return delta > 0 ? Math.floor(delta / MS_PER_MINUTE) : 0;
}

/**
 * What the timer should read right now.
 *
 * Reference order is the whole state machine:
 *  - running with a start time  → recorded + (now - start), live
 *  - running without one        → recorded (a corrupt row still shows a total)
 *  - not running                → recorded, frozen
 *
 * `recorded` is always authoritative over anything the component remembers,
 * because it is what the server already has.
 */
export function liveSeconds({
  recordedMinutes,
  startedAtMs,
  running,
  nowMs,
}: {
  recordedMinutes: number;
  startedAtMs: number | null;
  running: boolean;
  nowMs: number;
}): number {
  const recorded = Math.max(0, recordedMinutes) * 60;
  if (!running || startedAtMs === null) return recorded;
  return recorded + secondsBetween(startedAtMs, nowMs);
}

/** A session that is over — either paused or completed. */
export type TimerStop = {
  /** New absolute total for `StudyActivity.actualMinutes`. */
  actualMinutes: number;
  /** Seconds the run that just ended contributed, after clamping. */
  gainedSeconds: number;
};

/**
 * Fold a finished run into the total.
 *
 * `recordedMinutes` is the total the server already holds for this session.
 * The timer always sends an **absolute** total built from it rather than a
 * delta, so a duplicated request (double click, a retried fetch, a resumed
 * timer) recomputes the same number instead of adding it twice.
 *
 * `clampMs` drops nearly all of the run's seconds — used by "Complete" so that
 * ticking a session one second after pressing start does not record a full
 * minute the student never studied. Pause/blur keep the real elapsed time.
 */
export function stopRun({
  recordedMinutes,
  startedAtMs,
  nowMs,
  clampMs = false,
}: {
  recordedMinutes: number;
  startedAtMs: number | null;
  nowMs: number;
  clampMs?: boolean;
}): TimerStop {
  if (startedAtMs === null) return { actualMinutes: recordedMinutes, gainedSeconds: 0 };

  let gainSeconds = secondsBetween(startedAtMs, nowMs);
  if (clampMs && gainSeconds < 60) gainSeconds = 0;

  const totalSeconds = Math.max(0, recordedMinutes) * 60 + gainSeconds;
  return {
    actualMinutes: Math.floor(totalSeconds / 60),
    gainedSeconds: gainSeconds,
  };
}

/**
 * Is this activity's timer stale enough to be closed automatically?
 *
 * A timer runs on the server as a `startedAt` timestamp, so closing the tab
 * does not stop it. That is the point: the student keeps studying. But a
 * forgotten timer left overnight would otherwise bank 14 hours. Anything that
 * has been running past this window is treated as abandoned.
 */
export const MAX_TIMER_RUN_MS = 6 * 60 * 60_000;

export function isRunExpired(startedAtMs: number | null, nowMs: number): boolean {
  if (startedAtMs === null) return false;
  return nowMs - startedAtMs > MAX_TIMER_RUN_MS;
}

/** An activity as the planner/dashboard see it, reduced to timer fields. */
export type TimerFields = {
  status: string;
  actualMinutes: number | null;
  timerRunning: boolean | null;
  startedAt: Date | null;
};

/**
 * Should a run be closed before it is read?
 *
 * Only a running timer on a session that is still open can be closed. A
 * completed session has already had its final time banked, and re-running this
 * for it would be an overwrite, not a capture — which is one of the ways a
 * total gets flattened back to zero.
 */
export function shouldCloseRun(activity: TimerFields, nowMs: number): boolean {
  if (!activity.timerRunning || activity.status === "DONE") return false;
  return activity.startedAt !== null && isRunExpired(activity.startedAt.getTime(), nowMs);
}

/**
 * Resolve a stale run into the update that closes it.
 *
 * Returns `null` when there is nothing to do, so callers can skip the write
 * (and therefore never touch `actualMinutes` by accident on a read path).
 */
export function closeStaleRun(
  activity: TimerFields,
  nowMs: number,
): { actualMinutes: number; startedAt: Date } | null {
  if (!activity.timerRunning || activity.status === "DONE") return null;
  const startedAt = activity.startedAt;
  if (startedAt === null) return null;
  if (!isRunExpired(startedAt.getTime(), nowMs)) return null;

  // Bank only the maximum plausible run, not the whole abandoned span.
  const cappedEnd = startedAt.getTime() + MAX_TIMER_RUN_MS;
  const { actualMinutes } = stopRun({
    recordedMinutes: activity.actualMinutes ?? 0,
    startedAtMs: startedAt.getTime(),
    nowMs: cappedEnd,
  });

  return { actualMinutes, startedAt: new Date(cappedEnd) };
}

/**
 * `actualMinutes` formatter shared by the dashboard, the planner and the timer.
 *
 * Under an hour reads as `25m`; an hour or more as `1h 20m`. Zero reads as
 * `0m`, so "no time yet" is explicitly a zero rather than a blank that could be
 * mistaken for "not loaded".
 */
export function formatStudyTime(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}
