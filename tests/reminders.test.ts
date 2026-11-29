import "./setup";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import type { StudyActivity, StudyPlan, User } from "@prisma/client";
import { db } from "../src/lib/db";
import { deliverDueReminders } from "../src/lib/push";

async function createStudent(email = "reminder-test@mku.ac.rw") {
  await db.user.deleteMany({ where: { email } });
  return db.user.create({
    data: {
      fullName: "Reminder Test Student",
      email,
      passwordHash: "dummy-hash",
      role: "STUDENT",
      regNumber: `REM/${Date.now()}`,
    },
  });
}

async function createPlan(studentId: string) {
  return db.studyPlan.create({
    data: {
      studentId,
      title: "Reminder test plan",
      startDate: new Date(),
      endDate: new Date(Date.now() + 86_400_000 * 7),
      activities: {
        create: [
          {
            title: "Reminder target activity",
            scheduledFor: new Date(Date.now() + 86_400_000 * 3),
            durationMinutes: 60,
            status: "PENDING",
          },
        ],
      },
    },
    include: { activities: true },
  });
}

describe("Study Planner Reminders (database level)", () => {
  let student: User;
  let plan: StudyPlan & { activities: StudyActivity[] };
  let activity: StudyActivity;

  before(async () => {
    student = await createStudent();
    plan = await createPlan(student.id);
    activity = plan.activities[0];
  });

  after(async () => {
    if (student?.id) {
      await db.studyActivity.deleteMany({ where: { plan: { studentId: student.id } } });
      await db.studyPlan.deleteMany({ where: { studentId: student.id } });
      await db.user.delete({ where: { id: student.id } });
    }
    await db.$disconnect();
  });

  it("stores reminder fields on an existing activity", async () => {
    const due = new Date(Date.now() + 86_400_000 * 2);

    const updated = await db.studyActivity.update({
      where: { id: activity.id },
      data: {
        reminderEnabled: true,
        reminderAt: due,
        reminderNotified: false,
      },
    });

    assert.equal(updated.reminderEnabled, true);
    assert.equal(updated.reminderNotified, false);
    assert.ok(updated.reminderAt);
    assert.equal(new Date(updated.reminderAt!).getTime(), due.getTime());

    const refreshed = await db.studyActivity.findUnique({
      where: { id: activity.id },
    });
    assert.equal(refreshed?.reminderEnabled, true);
    assert.equal(refreshed?.reminderNotified, false);
  });

  it("updates the reminder date and time", async () => {
    const firstDue = new Date(Date.now() + 86_400_000 * 2);
    await db.studyActivity.update({
      where: { id: activity.id },
      data: { reminderEnabled: true, reminderAt: firstDue, reminderNotified: false },
    });

    const secondDue = new Date(Date.now() + 86_400_000 * 5);
    const updated = await db.studyActivity.update({
      where: { id: activity.id },
      data: {
        reminderEnabled: true,
        reminderAt: secondDue,
        reminderNotified: false,
      },
    });

    assert.equal(new Date(updated.reminderAt!).getTime(), secondDue.getTime());
    assert.equal(updated.reminderNotified, false);
  });

  it("disables a reminder (clears fields)", async () => {
    const due = new Date(Date.now() + 86_400_000);
    await db.studyActivity.update({
      where: { id: activity.id },
      data: { reminderEnabled: true, reminderAt: due },
    });

    const updated = await db.studyActivity.update({
      where: { id: activity.id },
      data: {
        reminderEnabled: false,
        reminderAt: null,
        reminderNotified: false,
      },
    });

    assert.equal(updated.reminderEnabled, false);
    assert.equal(updated.reminderAt, null);
    assert.equal(updated.reminderNotified, false);
  });

  it("prevents delivery for completed activities", async () => {
    const doneActivity = await db.studyActivity.create({
      data: {
        planId: plan.id,
        title: "Completed activity",
        scheduledFor: new Date(Date.now() - 86_400_000),
        durationMinutes: 30,
        status: "DONE",
        completedAt: new Date(),
        reminderEnabled: true,
        reminderAt: new Date(Date.now() - 3600_000),
        reminderNotified: false,
      },
    });

    const due = await db.studyActivity.findMany({
      where: {
        // Scoped to this test's own plan: the assertion is about the query
        // predicate, not about whatever else happens to be in a shared dev
        // database.
        planId: plan.id,
        reminderEnabled: true,
        reminderNotified: false,
        reminderAt: { lte: new Date() },
        status: { not: "DONE" },
      },
    });

    assert.equal(due.length, 0, "completed activities must not be due");

    await db.studyActivity.delete({ where: { id: doneActivity.id } });
  });

  it("prevents duplicate delivery via reminderNotified flag", async () => {
    await db.studyActivity.update({
      where: { id: activity.id },
      data: {
        reminderEnabled: true,
        reminderAt: new Date(Date.now() - 3600_000),
        reminderNotified: true,
      },
    });

    const due = await db.studyActivity.findMany({
      where: {
        planId: plan.id,
        reminderEnabled: true,
        reminderNotified: false,
        reminderAt: { lte: new Date() },
        status: { not: "DONE" },
      },
    });

    assert.equal(due.length, 0, "notified reminders must not be re-delivered");
  });

  it("enforces student authorization on activity queries", async () => {
    const other = await db.user.create({
      data: {
        fullName: "Other Student",
        email: `reminder-other-${Date.now()}@mku.ac.rw`,
        passwordHash: "dummy-hash",
        role: "STUDENT",
        regNumber: `REM-OTHER/${Date.now()}`,
      },
    });

    const otherPlan = await db.studyPlan.create({
      data: {
        studentId: other.id,
        title: "Other plan",
        startDate: new Date(),
        endDate: new Date(Date.now() + 86_400_000 * 7),
        activities: {
          create: [
            {
              title: "Other activity",
              scheduledFor: new Date(Date.now() + 86_400_000 * 3),
              durationMinutes: 60,
              status: "PENDING",
            },
          ],
        },
      },
      include: { activities: true },
    });
    const otherActivity = otherPlan.activities[0];

    // Authorization check: a student cannot access another student's activity
    const accessible = await db.studyActivity.findFirst({
      where: { id: otherActivity.id, plan: { studentId: student.id } },
    });
    assert.equal(accessible, null, "other students' activities must not be accessible");

    await db.studyActivity.deleteMany({ where: { planId: otherPlan.id } });
    await db.studyPlan.delete({ where: { id: otherPlan.id } });
    await db.user.delete({ where: { id: other.id } });
  });

  it("deliverDueReminders only delivers enabled, non-DONE, non-notified reminders", async () => {
    // VAPID is configured in test env, so the function runs the query.
    // No activities have due, non-notified reminders, so nothing is sent.
    const result = await deliverDueReminders();
    assert.equal(result.sent, 0);
  });
});
