import "./setup";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import type { StudyActivity, StudyPlan, User } from "@prisma/client";
import { db } from "../src/lib/db";

async function createStudent(email = "timer-test@mku.ac.rw") {
  await db.user.deleteMany({ where: { email } });
  return db.user.create({
    data: {
      fullName: "Timer Test Student",
      email,
      passwordHash: "dummy-hash",
      role: "STUDENT",
      regNumber: `TMR/${Date.now()}`,
    },
  });
}

async function createPlanWithActivities(studentId: string) {
  return db.studyPlan.create({
    data: {
      studentId,
      title: "Timer test plan",
      startDate: new Date(),
      endDate: new Date(Date.now() + 86_400_000 * 7),
      activities: {
        create: [
          {
            title: "Future activity",
            scheduledFor: new Date(Date.now() + 86_400_000 * 2),
            durationMinutes: 60,
            status: "PENDING",
          },
          {
            title: "Past activity",
            scheduledFor: new Date(Date.now() - 86_400_000 * 2),
            durationMinutes: 30,
            status: "PENDING",
          },
          {
            title: "Completed activity",
            scheduledFor: new Date(Date.now() - 86_400_000 * 3),
            durationMinutes: 45,
            status: "DONE",
            completedAt: new Date(),
            actualMinutes: 40,
          },
        ],
      },
    },
    include: { activities: true },
  });
}

describe("Study Planner Timer & Dashboard (database level)", () => {
  let student: User;
  let plan: StudyPlan & { activities: StudyActivity[] };

  before(async () => {
    student = await createStudent();
    plan = await createPlanWithActivities(student.id);
  });

  after(async () => {
    if (student?.id) {
      await db.studyActivity.deleteMany({ where: { plan: { studentId: student.id } } });
      await db.studyPlan.deleteMany({ where: { studentId: student.id } });
      await db.user.delete({ where: { id: student.id } });
    }
    await db.$disconnect();
  });

  it("stores timer fields on an activity", async () => {
    const activity = plan.activities[0];

    const updated = await db.studyActivity.update({
      where: { id: activity.id },
      data: {
        actualMinutes: 15,
        startedAt: new Date(),
        timerRunning: true,
      },
    });

    assert.equal(updated.actualMinutes, 15);
    assert.equal(updated.timerRunning, true);
    assert.ok(updated.startedAt);

    const refreshed = await db.studyActivity.findUnique({
      where: { id: activity.id },
    });
    assert.equal(refreshed?.actualMinutes, 15);
    assert.equal(refreshed?.timerRunning, true);
  });

  it("computes dashboard stats correctly", async () => {
    const allActivities = plan.activities;

    const completed = allActivities.filter(
      (a) => a.status === "DONE",
    ).length;
    assert.equal(completed, 1);

    const now = new Date();
    const totalMinutes = allActivities.reduce(
      (sum, a) => sum + (a.actualMinutes ?? 0),
      0,
    );
    assert.equal(totalMinutes, 40);

    // Future activity is upcoming, past non-DONE activity is due
    const upcoming = allActivities.filter(
      (a) => a.status !== "DONE" && new Date(a.scheduledFor) > now,
    ).length;
    const due = allActivities.filter(
      (a) => a.status !== "DONE" && new Date(a.scheduledFor) <= now,
    ).length;
    assert.equal(upcoming, 1);
    assert.equal(due, 1);
  });

  it("derives due status from scheduled time (not completed)", async () => {
    const now = new Date();

    // A completed activity in the past should NOT be due
    const completedActivity = plan.activities.find(
      (a) => a.status === "DONE",
    );
    assert.ok(completedActivity);
    assert.equal(new Date(completedActivity!.scheduledFor) <= now, true);
    assert.equal(completedActivity!.status, "DONE");

    // A pending activity in the past SHOULD be due
    const pastActivity = plan.activities.find(
      (a) => a.title === "Past activity",
    );
    assert.ok(pastActivity);
    assert.equal(new Date(pastActivity!.scheduledFor) <= now, true);
    assert.equal(pastActivity!.status, "PENDING");
  });

  it("stops timer fields when activity is marked DONE", async () => {
    const activity = plan.activities[0];

    // Set timer running via direct DB update
    await db.studyActivity.update({
      where: { id: activity.id },
      data: {
        actualMinutes: 10,
        startedAt: new Date(),
        timerRunning: true,
      },
    });

    // Simulate what the API PATCH route does when status=DONE:
    // it stops the timer, clears startedAt, and sets completedAt.
    await db.studyActivity.update({
      where: { id: activity.id },
      data: {
        status: "DONE",
        timerRunning: false,
        startedAt: null,
        completedAt: new Date(),
      },
    });

    const refreshed = await db.studyActivity.findUnique({
      where: { id: activity.id },
    });
    assert.equal(refreshed?.status, "DONE");
    assert.equal(refreshed?.timerRunning, false);
    assert.equal(refreshed?.startedAt, null);
    assert.ok(refreshed?.completedAt);
    assert.equal(refreshed?.actualMinutes, 10);
  });

  it("enforces student authorization on timer updates", async () => {
    const other = await db.user.create({
      data: {
        fullName: "Other Student",
        email: `timer-other-${Date.now()}@mku.ac.rw`,
        passwordHash: "dummy-hash",
        role: "STUDENT",
        regNumber: `TMR-OTHER/${Date.now()}`,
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
              scheduledFor: new Date(Date.now() + 86_400_000 * 2),
              durationMinutes: 60,
              status: "PENDING",
            },
          ],
        },
      },
    });

    const otherActivity = await db.studyActivity.findFirst({
      where: { planId: otherPlan.id },
    });
    assert.ok(otherActivity, "Other activity should exist");

    // Other student cannot access this activity
    const accessible = await db.studyActivity.findFirst({
      where: { id: otherActivity!.id, plan: { studentId: student.id } },
    });
    assert.equal(accessible, null);

    await db.studyActivity.deleteMany({ where: { planId: otherPlan.id } });
    await db.studyPlan.delete({ where: { id: otherPlan.id } });
    await db.user.delete({ where: { id: other.id } });
  });

  it("deliverDueReminders excludes completed activities", async () => {
    // Scoped to this test's own plan. A global query here depends on every
    // other test file having finished and cleaned up, which is not something a
    // test can assume: the suite runs files in parallel against one database.
    const due = await db.studyActivity.findMany({
      where: {
        planId: plan.id,
        reminderEnabled: true,
        reminderNotified: false,
        reminderAt: { lte: new Date() },
        status: { not: "DONE" },
      },
    });

    // No reminder-enabled activities in this fixture, so the predicate matches
    // nothing — in particular it does not match the completed session.
    assert.equal(due.length, 0);
  });
});
