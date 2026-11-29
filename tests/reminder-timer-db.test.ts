import "./setup";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { db } from "../src/lib/db";
import {
  buildActivityUpdate,
  type TimerRow,
} from "../src/lib/activity-update";
import { totalStudyMinutes } from "../src/lib/study-activity-server";

/**
 * Database-level checks for the reminder → timer link: the session that a
 * reminder belongs to is the same row the timer banks time into, the planned
 * duration is stored next to it, and one student's session is invisible to
 * another. The routes themselves are driven end to end by
 * `scripts/verify-reminder-timer.js`.
 */

const tag = `link-${Date.now()}`;
const min = (n: number) => n * 60_000;

describe("Reminder → timer link (database level)", () => {
  let studentId: string;
  let planId: string;
  let activityId: string;

  before(async () => {
    const student = await db.user.create({
      data: {
        fullName: "Reminder Timer Student",
        email: `${tag}@mku.ac.rw`,
        passwordHash: "dummy-hash",
        role: "STUDENT",
        regNumber: `LNK/${randomUUID()}`,
      },
      select: { id: true },
    });
    studentId = student.id;

    const plan = await db.studyPlan.create({
      data: {
        studentId,
        title: `${tag} plan`,
        startDate: new Date(),
        endDate: new Date(Date.now() + 7 * 86_400_000),
      },
      select: { id: true },
    });
    planId = plan.id;

    const activity = await db.studyActivity.create({
      data: {
        planId,
        title: "Reminder timer session",
        scheduledFor: new Date(),
        durationMinutes: 45,
        status: "PENDING",
      },
      select: { id: true },
    });
    activityId = activity.id;
  });

  after(async () => {
    await db.studyActivity.deleteMany({ where: { planId } });
    await db.studyPlan.deleteMany({ where: { id: planId } });
    await db.user.deleteMany({ where: { id: studentId } });
    await db.$disconnect();
  });

  async function readRow(): Promise<TimerRow> {
    return db.studyActivity.findUniqueOrThrow({
      where: { id: activityId },
      select: {
        id: true,
        status: true,
        actualMinutes: true,
        startedAt: true,
        timerRunning: true,
      },
    });
  }

  /** Apply the same update the route applies, with the same guard. */
  async function apply(intent: Parameters<typeof buildActivityUpdate>[1], at: Date) {
    const current = await readRow();
    const { data, started } = buildActivityUpdate(current, intent, at);
    const { count } = await db.studyActivity.updateMany({
      where: {
        id: current.id,
        actualMinutes: current.actualMinutes,
        timerRunning: current.timerRunning,
        startedAt: current.startedAt,
      },
      data,
    });
    return { applied: count === 1, started, data };
  }

  it("stores a planned duration on the session the reminder belongs to", async () => {
    const updated = await db.studyActivity.update({
      where: { id: activityId },
      data: {
        durationMinutes: 50,
        reminderEnabled: true,
        reminderAt: new Date(Date.now() - min(1)),
        reminderNotified: false,
      },
      select: { durationMinutes: true, reminderEnabled: true },
    });

    assert.equal(updated.durationMinutes, 50);
    assert.equal(updated.reminderEnabled, true);
  });

  it("does not record study time when the reminder falls due", async () => {
    // The reminder is already due; reading it (which is all the planner does)
    // must leave the session untouched.
    const before = await readRow();
    assert.equal(before.actualMinutes, 0);
    assert.equal(before.timerRunning, false);
    assert.equal(await totalStudyMinutes(studentId), 0);
  });

  it("starts the same session from its reminder", async () => {
    const started = await apply({ start: true }, new Date());
    assert.equal(started.started, true);

    const row = await readRow();
    assert.equal(row.id, activityId, "the run belongs to the reminded session");
    assert.equal(row.timerRunning, true);
    assert.ok(row.startedAt);
    assert.equal(row.actualMinutes, 0, "starting is not studying");
  });

  it("does not open a second run when start arrives again", async () => {
    const first = await readRow();

    // A second click, a second tab, or the notification action arriving after
    // the button was pressed: all send the same start.
    const again = await apply({ start: true }, new Date());
    assert.equal(again.started, false);

    const after = await readRow();
    assert.equal(after.startedAt?.getTime(), first.startedAt?.getTime());
    assert.equal(after.timerRunning, true);

    // And there is still exactly one running session for this student.
    const running = await db.studyActivity.count({
      where: { plan: { studentId }, timerRunning: true },
    });
    assert.equal(running, 1);
  });

  it("keeps the recorded time when the page is refreshed and resumed", async () => {
    // Ten minutes pass, the student pauses: that is the banked value.
    const paused = await apply({ stop: true }, new Date(Date.now() + min(10)));
    assert.equal(paused.data.actualMinutes, 10);

    // A refresh reads the row again; nothing resets.
    assert.equal((await readRow()).actualMinutes, 10);

    // Resuming continues the same session from 10.
    const resumed = await apply({ start: true }, new Date(Date.now() + min(11)));
    assert.equal(resumed.data.actualMinutes, 10);

    const stopped = await apply({ stop: true }, new Date(Date.now() + min(16)));
    assert.equal(stopped.data.actualMinutes, 15, "10 banked + 5 resumed");
    assert.equal(await totalStudyMinutes(studentId), 15);
  });

  it("completes once and never double-counts", async () => {
    const first = await apply(
      { stop: true, status: "DONE", knownMinutes: 15 },
      new Date(Date.now() + min(20)),
    );
    assert.equal(first.data.status, "DONE");
    assert.equal(first.data.actualMinutes, 15);

    const second = await apply(
      { stop: true, status: "DONE", knownMinutes: 15 },
      new Date(Date.now() + min(21)),
    );
    assert.equal(second.data.actualMinutes, 15);
    assert.equal(await totalStudyMinutes(studentId), 15);
  });

  it("is invisible to another student", async () => {
    const other = await db.user.create({
      data: {
        fullName: "Other Reminder Timer Student",
        email: `${tag}-other@mku.ac.rw`,
        passwordHash: "dummy-hash",
        role: "STUDENT",
        regNumber: `LNK-O/${randomUUID()}`,
      },
      select: { id: true },
    });

    // The ownership predicate every activity route uses.
    const mine = await db.studyActivity.findFirst({
      where: { id: activityId, plan: { studentId: other.id } },
    });
    assert.equal(mine, null, "another student cannot reach this session");

    const theirReminder = await db.studyActivity.updateMany({
      where: { id: activityId, plan: { studentId: other.id } },
      data: { reminderEnabled: false },
    });
    assert.equal(theirReminder.count, 0, "nor change its reminder");

    assert.equal(await totalStudyMinutes(other.id), 0);

    await db.user.deleteMany({ where: { id: other.id } });
  });
});
