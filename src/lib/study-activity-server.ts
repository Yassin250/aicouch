import { db } from "@/lib/db";
import {
  closeStaleRun,
  shouldCloseRun,
  type TimerFields,
} from "@/lib/study-timer";

/**
 * A timer keeps running on the server after the tab closes — that is what makes
 * "close the laptop and keep studying" work. The consequence is that the
 * database can hold a `startedAt` from hours ago, and every read path would then
 * report an ever-growing live number that was never actually banked.
 *
 * These two helpers are the only places that reconcile that, and they are used
 * by the planner page, the dashboard aggregate and the activities API, so all
 * four screens always show the same total.
 */

/**
 * Bank an abandoned run before it is read.
 *
 * Writes only `actualMinutes` and `startedAt`, only when the run is genuinely
 * stale, and computes from the value it just read — so it can never zero a
 * total. Returns the activity unchanged when there is nothing to do, which is
 * the normal path.
 */
export async function settleActivity<T extends TimerFields & { id: string }>(
  activity: T,
  nowMs: number,
): Promise<T> {
  if (!shouldCloseRun(activity, nowMs)) return activity;

  const closed = closeStaleRun(activity, nowMs);
  if (!closed) return activity;

  // Conditional on the exact `startedAt` we just read: if another request
  // closed this run in the meantime, this matches nothing and does not
  // overwrite its result.
  const { count } = await db.studyActivity.updateMany({
    where: { id: activity.id, startedAt: activity.startedAt },
    data: { actualMinutes: closed.actualMinutes, startedAt: closed.startedAt, timerRunning: false },
  });

  if (count === 1) {
    return { ...activity, ...closed, timerRunning: false };
  }

  // Someone else won the close. Read their result rather than guessing.
  const fresh = await db.studyActivity.findUnique({
    where: { id: activity.id },
    select: { actualMinutes: true, timerRunning: true, startedAt: true },
  });
  return fresh ? { ...activity, ...fresh } : activity;
}

/** Same reconciliation, for a list of activities read together. */
export async function settleActivities<T extends TimerFields & { id: string }>(
  activities: T[],
  nowMs: number,
): Promise<T[]> {
  const stale = activities.filter((activity) => shouldCloseRun(activity, nowMs));
  if (stale.length === 0) return activities;

  const settled = await Promise.all(stale.map((a) => settleActivity(a, nowMs)));
  const byId = new Map(settled.map((a) => [a.id, a]));
  return activities.map((activity) => byId.get(activity.id) ?? activity);
}

/**
 * Total recorded study time for a student, from `actualMinutes` only.
 *
 * Deliberately not `durationMinutes`: planned time is an intention, not study.
 * Runs in progress are not included either — an unfinished run has no saved
 * value yet, and inventing one here would make the dashboard disagree with the
 * planner's per-session column.
 */
export async function totalStudyMinutes(studentId: string): Promise<number> {
  const result = await db.studyActivity.aggregate({
    where: { plan: { studentId } },
    _sum: { actualMinutes: true },
  });

  return result._sum.actualMinutes ?? 0;
}
