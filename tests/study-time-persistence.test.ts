import "./setup";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { db } from "../src/lib/db";
import { settleActivities, totalStudyMinutes } from "../src/lib/study-activity-server";
import { formatStudyTime, stopRun } from "../src/lib/study-timer";

/**
 * These exercise the same code the API route uses (the `stopRun` /
 * `settleActivities` / `totalStudyMinutes` helpers), against a real database.
 *
 * The route itself is covered end-to-end by `scripts/verify-timer.js`, which
 * drives the running application in a real browser.
 */

const tag = `timer-${Date.now()}`;
const min = (n: number) => n * 60_000;

describe("Study time: persisted value, aggregation and idempotency", () => {
  let studentId: string;
  let planId: string;
  let activityId: string;

  before(async () => {
    const student = await db.user.create({
      data: {
        fullName: "Timer Persistence Student",
        email: `${tag}@mku.ac.rw`,
        passwordHash: "dummy-hash",
        role: "STUDENT",
        regNumber: `TMR/${randomUUID()}`,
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
        title: "Timer persistence session",
        scheduledFor: new Date(),
        durationMinutes: 60,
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

  async function read() {
    const row = await db.studyActivity.findUniqueOrThrow({
      where: { id: activityId },
      select: {
        actualMinutes: true,
        timerRunning: true,
        startedAt: true,
        status: true,
      },
    });
    return row;
  }

  /** Persist the result of a finished run, the way the PATCH route does. */
  async function bank(recordedMinutes: number, startedAtMs: number | null) {
    const { actualMinutes } = stopRun({
      recordedMinutes,
      startedAtMs,
      nowMs: Date.now(),
    });
    await db.studyActivity.update({
      where: { id: activityId },
      data: { actualMinutes, timerRunning: false, startedAt: null },
    });
    return actualMinutes;
  }

  it("saves the time a run actually took to the database", async () => {
    const startedAt = Date.now() - min(25);
    await db.studyActivity.update({
      where: { id: activityId },
      data: { timerRunning: true, startedAt: new Date(startedAt) },
    });

    const saved = await bank(0, startedAt);
    assert.equal(saved, 25);

    const row = await read();
    assert.equal(row.actualMinutes, 25, "actualMinutes must be persisted");
    assert.equal(row.timerRunning, false);
    assert.equal(row.startedAt, null);
  });

  it("retains the saved total while the timer is paused", async () => {
    const before = await read();
    assert.equal(before.actualMinutes, 25);

    // A skipped poll, a refresh or a page render must not reset it.
    await db.studyActivity.update({
      where: { id: activityId },
      data: { timerRunning: false },
    });

    const after = await read();
    assert.equal(after.actualMinutes, 25, "paused time must survive a refresh");
  });

  it("adds a resumed run to the time already recorded", async () => {
    const startedAt = Date.now() - min(40);
    await db.studyActivity.update({
      where: { id: activityId },
      data: { timerRunning: true, startedAt: new Date(startedAt) },
    });

    const saved = await bank(25, startedAt);
    assert.equal(saved, 65, "25 banked + 40 resumed = 65");
  });

  it("completing a session commits the final total", async () => {
    const startedAt = Date.now() - min(15);
    await db.studyActivity.update({
      where: { id: activityId },
      data: { status: "PENDING", timerRunning: true, startedAt: new Date(startedAt) },
    });

    const saved = await bank(65, startedAt);
    await db.studyActivity.update({
      where: { id: activityId },
      data: {
        status: "DONE",
        completedAt: new Date(),
        actualMinutes: saved,
        timerRunning: false,
        startedAt: null,
      },
    });

    const row = await read();
    assert.equal(row.status, "DONE");
    assert.equal(row.actualMinutes, 80, "65 + 15 = 80 minutes (1h 20m)");
    assert.equal(formatStudyTime(row.actualMinutes), "1h 20m");
  });

  it("does not count planned duration when a session completes", async () => {
    const row = await db.studyActivity.findUniqueOrThrow({
      where: { id: activityId },
      select: { actualMinutes: true, durationMinutes: true },
    });
    // Planned 60, studied 80 — the dashboard must use the real figure.
    assert.equal(row.durationMinutes, 60);
    assert.equal(row.actualMinutes, 80);
  });

  it("aggregates the dashboard total from actualMinutes only", async () => {
    const total = await totalStudyMinutes(studentId);
    assert.equal(total, 80);
    assert.equal(formatStudyTime(total), "1h 20m");
  });

  it("does not double-count when completion is submitted twice", async () => {
    // Second submission of the same completion: nothing is running, so the
    // finalisation is a no-op for the total.
    const row = await read();
    const second = stopRun({
      recordedMinutes: row.actualMinutes,
      startedAtMs: row.startedAt?.getTime() ?? null,
      nowMs: Date.now(),
      clampMs: true,
    });
    assert.equal(second.actualMinutes, 80);
    assert.equal(second.gainedSeconds, 0);

    await db.studyActivity.update({
      where: { id: activityId },
      data: { status: "DONE", actualMinutes: second.actualMinutes },
    });

    assert.equal(await totalStudyMinutes(studentId), 80);
  });

  it("never overwrites an existing total with zero", async () => {
    // A refresh/reset request that carries no new time must leave the value.
    await db.studyActivity.update({
      where: { id: activityId },
      data: { timerRunning: false, startedAt: null },
    });
    const row = await read();
    assert.equal(row.actualMinutes, 80);

    // And the settle path must not touch a closed session at all.
    const settled = await settleActivities(
      [
        {
          id: activityId,
          status: row.status,
          actualMinutes: row.actualMinutes,
          timerRunning: row.timerRunning,
          startedAt: row.startedAt,
        },
      ],
      Date.now(),
    );
    assert.equal(settled[0].actualMinutes, 80);
  });

  it("banks an abandoned run on read, capped at the maximum run", async () => {
    const abandonedStart = Date.now() - 10 * 60 * min(1);
    await db.studyActivity.update({
      where: { id: activityId },
      data: { status: "PENDING", startedAt: new Date(abandonedStart), timerRunning: true },
    });

    const settled = await settleActivities(
      [
        {
          id: activityId,
          status: "PENDING",
          actualMinutes: 80,
          timerRunning: true,
          startedAt: new Date(abandonedStart),
        },
      ],
      Date.now(),
    );

    // 6 h cap on top of the 80 minutes already recorded.
    assert.equal(settled[0].actualMinutes, 80 + 360);
    assert.equal(settled[0].timerRunning, false);

    const row = await read();
    assert.equal(row.actualMinutes, 440, "the settled value is written, not just displayed");
  });

  it("leaves a legitimate run in progress alone", async () => {
    await db.studyActivity.update({
      where: { id: activityId },
      data: { actualMinutes: 5, startedAt: new Date(Date.now() - min(2)), timerRunning: true },
    });

    const settled = await settleActivities(
      [
        {
          id: activityId,
          status: "PENDING",
          actualMinutes: 5,
          timerRunning: true,
          startedAt: new Date(Date.now() - min(2)),
        },
      ],
      Date.now(),
    );

    assert.equal(settled[0].actualMinutes, 5);
    assert.equal(settled[0].timerRunning, true);
  });

  it("sums several sessions into one dashboard figure", async () => {
    // A second, clean student with the three sessions from the requirement.
    const other = await db.user.create({
      data: {
        fullName: "Timer Sum Student",
        email: `${tag}-sum@mku.ac.rw`,
        passwordHash: "dummy-hash",
        role: "STUDENT",
        regNumber: `TMR-SUM/${randomUUID()}`,
      },
      select: { id: true },
    });
    const otherPlan = await db.studyPlan.create({
      data: {
        studentId: other.id,
        title: `${tag} sum plan`,
        startDate: new Date(),
        endDate: new Date(Date.now() + 7 * 86_400_000),
      },
      select: { id: true },
    });

    await db.studyActivity.createMany({
      data: [
        { planId: otherPlan.id, title: "S1", scheduledFor: new Date(), durationMinutes: 25, status: "DONE", actualMinutes: 25 },
        { planId: otherPlan.id, title: "S2", scheduledFor: new Date(), durationMinutes: 60, status: "DONE", actualMinutes: 40 },
        { planId: otherPlan.id, title: "S3", scheduledFor: new Date(), durationMinutes: 30, status: "DONE", actualMinutes: 15 },
      ],
    });

    assert.equal(await totalStudyMinutes(other.id), 80);
    assert.equal(formatStudyTime(await totalStudyMinutes(other.id)), "1h 20m");

    // Planned totals must not leak in: 25 + 60 + 30 = 115.
    assert.notEqual(await totalStudyMinutes(other.id), 115);

    await db.studyActivity.deleteMany({ where: { planId: otherPlan.id } });
    await db.studyPlan.deleteMany({ where: { id: otherPlan.id } });
    await db.user.deleteMany({ where: { id: other.id } });
  });
});
