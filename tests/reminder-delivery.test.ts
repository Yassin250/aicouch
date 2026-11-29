import "./setup";
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import type { StudyPlan, User } from "@prisma/client";

import { db } from "../src/lib/db";
import {
  deliverDueReminders,
  acknowledgeDeviceReminder,
  deliveredIdsForEndpoint,
} from "../src/lib/push";

/**
 * These tests exercise the real delivery engine against the real database.
 *
 * The push transport is stubbed by pointing the subscriptions at endpoints the
 * push service rejects: what matters here is the bookkeeping around a send —
 * who may send, what is written after success or failure, and what happens
 * when two cycles race.
 */

async function createStudent(email: string) {
  await db.user.deleteMany({ where: { email } });
  return db.user.create({
    data: {
      fullName: "Delivery Test Student",
      email,
      passwordHash: "dummy-hash",
      role: "STUDENT",
      regNumber: `DLV/${Date.now()}${Math.floor(Math.random() * 1000)}`,
    },
  });
}

async function createPlanWithReminder(
  studentId: string,
  overrides: {
    reminderAt: Date;
    status?: string;
    reminderNotified?: boolean;
    reminderClaimedAt?: Date | null;
    title?: string;
  },
) {
  return db.studyPlan.create({
    data: {
      studentId,
      title: "Delivery test plan",
      startDate: new Date(),
      endDate: new Date(Date.now() + 7 * 86_400_000),
      activities: {
        create: [
          {
            title: overrides.title ?? "Delivery target",
            scheduledFor: new Date(Date.now() + 3_600_000),
            durationMinutes: 45,
            status: overrides.status ?? "PENDING",
            reminderEnabled: true,
            reminderAt: overrides.reminderAt,
            reminderNotified: overrides.reminderNotified ?? false,
            reminderClaimedAt: overrides.reminderClaimedAt ?? null,
          },
        ],
      },
    },
    include: { activities: true },
  });
}

describe("Reminder delivery is exactly once", () => {
  let student: User;
  const plans: string[] = [];

  before(async () => {
    student = await createStudent("delivery-test@mku.ac.rw");
  });

  after(async () => {
    await db.reminderDelivery.deleteMany({
      where: { activity: { plan: { studentId: student.id } } },
    });
    await db.pushSubscription.deleteMany({ where: { studentId: student.id } });
    await db.studyActivity.deleteMany({ where: { plan: { studentId: student.id } } });
    await db.studyPlan.deleteMany({ where: { studentId: student.id } });
    await db.user.delete({ where: { id: student.id } });
    await db.$disconnect();
  });

  beforeEach(async () => {
    if (plans.length) {
      await db.studyActivity.deleteMany({ where: { planId: { in: plans } } });
      await db.studyPlan.deleteMany({ where: { id: { in: plans } } });
      plans.length = 0;
    }
  });

  it("never notifies a completed session", async () => {
    const plan: StudyPlan & { activities: { id: string }[] } =
      await createPlanWithReminder(student.id, {
        reminderAt: new Date(Date.now() - 60_000),
        status: "DONE",
      });
    plans.push(plan.id);

    const before = await db.studyActivity.findUnique({
      where: { id: plan.activities[0].id },
    });

    await deliverDueReminders();

    const after = await db.studyActivity.findUnique({
      where: { id: plan.activities[0].id },
    });

    assert.equal(after?.reminderNotified, false);
    assert.equal(after?.reminderClaimedAt?.getTime(), before?.reminderClaimedAt?.getTime());
  });

  it("leaves an undelivered reminder retryable when nothing was pushed", async () => {
    // No subscription for this student: the claim must be released so a later
    // cycle (after the student enables push) still delivers it.
    const plan = await createPlanWithReminder(student.id, {
      reminderAt: new Date(Date.now() - 60_000),
    });
    plans.push(plan.id);
    const activityId = plan.activities[0].id;

    const result = await deliverDueReminders();
    assert.ok(result.noSubscriptions >= 1);

    const row = await db.studyActivity.findUnique({ where: { id: activityId } });
    assert.equal(row?.reminderNotified, false, "not notified without delivery");
    assert.equal(row?.reminderClaimedAt, null, "claim released for a retry");
  });

  it("does not mark a reminder notified when the push service rejects it", async () => {
    // A syntactically valid but unreachable endpoint: web-push fails, and the
    // reminder must stay undelivered rather than being silently dropped.
    await db.pushSubscription.create({
      data: {
        studentId: student.id,
        endpoint: `https://127.0.0.1:9/blackhole/${Date.now()}`,
        p256dh:
          "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
        auth: "tBHItJI5svbpez7KI4CCXg",
      },
    });

    const plan = await createPlanWithReminder(student.id, {
      reminderAt: new Date(Date.now() - 60_000),
    });
    plans.push(plan.id);
    const activityId = plan.activities[0].id;

    await deliverDueReminders();

    const row = await db.studyActivity.findUnique({ where: { id: activityId } });
    assert.equal(row?.reminderNotified, false, "failed delivery must not count");
    assert.equal(
      row?.reminderClaimedAt,
      null,
      "failed delivery must release the claim so it retries",
    );

    const deliveries = await db.reminderDelivery.count({ where: { activityId } });
    assert.equal(deliveries, 0);
  });

  it("lets only one concurrent cycle claim a reminder", async () => {
    const plan = await createPlanWithReminder(student.id, {
      reminderAt: new Date(Date.now() - 30_000),
    });
    plans.push(plan.id);
    const activityId = plan.activities[0].id;

    // Simulate two scheduler cycles starting at the same moment.
    const [first, second] = await Promise.all([
      deliverDueReminders(),
      deliverDueReminders(),
    ]);

    const row = await db.studyActivity.findUnique({ where: { id: activityId } });

    // Whatever happened, the reminder must not be left claimed.
    assert.equal(row?.reminderClaimedAt, null);
    // And it must not be notified twice over.
    assert.ok(
      (first.notified + second.notified) <= 1,
      `two cycles notified the same reminder: ${first.notified} + ${second.notified}`,
    );
  });

  it("does not re-send a reminder that was already delivered", async () => {
    const plan = await createPlanWithReminder(student.id, {
      reminderAt: new Date(Date.now() - 60_000),
      reminderNotified: true,
    });
    plans.push(plan.id);
    const activityId = plan.activities[0].id;

    const result = await deliverDueReminders();

    assert.equal(result.sent, 0);
    const deliveries = await db.reminderDelivery.count({ where: { activityId } });
    assert.equal(deliveries, 0);
  });

  it("ignores reminders that are not yet due", async () => {
    const plan = await createPlanWithReminder(student.id, {
      reminderAt: new Date(Date.now() + 10 * 60_000),
    });
    plans.push(plan.id);

    const result = await deliverDueReminders();
    assert.equal(result.sent, 0);
  });

  it("does not resurrect reminders that are hours stale", async () => {
    const plan = await createPlanWithReminder(student.id, {
      reminderAt: new Date(Date.now() - 12 * 3_600_000),
    });
    plans.push(plan.id);
    const activityId = plan.activities[0].id;

    const result = await deliverDueReminders();
    assert.equal(result.sent, 0);

    const row = await db.studyActivity.findUnique({ where: { id: activityId } });
    assert.equal(row?.reminderNotified, false);
  });
});

describe("Per-device delivery log", () => {
  let student: User;
  let other: User;

  before(async () => {
    student = await createStudent("device-test@mku.ac.rw");
    other = await createStudent("device-test-other@mku.ac.rw");
  });

  after(async () => {
    for (const id of [student.id, other.id]) {
      await db.reminderDelivery.deleteMany({
        where: { activity: { plan: { studentId: id } } },
      });
      await db.studyActivity.deleteMany({ where: { plan: { studentId: id } } });
      await db.studyPlan.deleteMany({ where: { studentId: id } });
      await db.user.delete({ where: { id } });
    }
    await db.$disconnect();
  });

  it("records a separate row per device and is idempotent", async () => {
    const plan = await createPlanWithReminder(student.id, {
      reminderAt: new Date(Date.now() - 60_000),
    });
    const activityId = plan.activities[0].id;

    const laptop = "tab:laptop-1";
    const phone = "push:https://fcm.googleapis.com/fcm/send/phone";

    assert.equal(
      await acknowledgeDeviceReminder({
        activityId,
        studentId: student.id,
        endpoint: laptop,
      }),
      true,
    );
    // Acknowledging twice on the same device must not create a second row.
    await acknowledgeDeviceReminder({
      activityId,
      studentId: student.id,
      endpoint: laptop,
    });
    await acknowledgeDeviceReminder({
      activityId,
      studentId: student.id,
      endpoint: phone,
    });

    assert.deepEqual(await deliveredIdsForEndpoint(student.id, laptop), [activityId]);
    assert.deepEqual(await deliveredIdsForEndpoint(student.id, phone), [activityId]);
    assert.equal(await db.reminderDelivery.count({ where: { activityId } }), 2);

    // One device's record does not silence another device.
    assert.deepEqual(
      await deliveredIdsForEndpoint(student.id, "tab:tablet-3"),
      [],
    );
  });

  it("refuses to acknowledge another student's reminder", async () => {
    const plan = await createPlanWithReminder(student.id, {
      reminderAt: new Date(Date.now() - 60_000),
    });
    const activityId = plan.activities[0].id;

    const recorded = await acknowledgeDeviceReminder({
      activityId,
      studentId: other.id,
      endpoint: "tab:intruder",
    });

    assert.equal(recorded, false);
    assert.equal(
      await db.reminderDelivery.count({ where: { endpoint: "tab:intruder" } }),
      0,
    );
  });

  it("marks the reminder as reached when a device shows it", async () => {
    const plan = await createPlanWithReminder(student.id, {
      reminderAt: new Date(Date.now() - 60_000),
    });
    const activityId = plan.activities[0].id;

    await acknowledgeDeviceReminder({
      activityId,
      studentId: student.id,
      endpoint: "tab:reached",
    });

    const row = await db.studyActivity.findUnique({ where: { id: activityId } });
    assert.ok(row?.reminderLastNotifiedAt, "reaching a device records a timestamp");
  });

  it("deletes delivery rows when the activity is deleted", async () => {
    const plan = await createPlanWithReminder(student.id, {
      reminderAt: new Date(Date.now() - 60_000),
    });
    const activityId = plan.activities[0].id;

    await acknowledgeDeviceReminder({
      activityId,
      studentId: student.id,
      endpoint: "tab:cascade",
    });

    await db.studyActivity.delete({ where: { id: activityId } });

    assert.equal(
      await db.reminderDelivery.count({ where: { activityId } }),
      0,
      "cascade delete keeps the log from growing orphans",
    );
  });
});
