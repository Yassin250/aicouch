import "./setup";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { db } from "../src/lib/db";
import {
  loadNotificationCentre,
  markAllNotificationsRead,
  markNotificationRead,
  raiseDueNotifications,
} from "../src/lib/notification-server";

/**
 * Database-level checks for the in-app notification centre: raising is
 * idempotent, every read is scoped to one student, and marking read is safe.
 *
 * The routes themselves are driven end to end by
 * `scripts/verify-notification-centre.js`.
 */

const tag = `nc-${Date.now()}`;
const min = (n: number) => n * 60_000;

describe("In-app notification centre (database level)", () => {
  let studentId: string;
  let otherId: string;
  let planId: string;
  let dueActivityId: string;
  let futureActivityId: string;

  before(async () => {
    async function makeStudent(label: string) {
      const user = await db.user.create({
        data: {
          fullName: `Notification ${label}`,
          email: `${tag}-${label}@mku.ac.rw`,
          passwordHash: "dummy-hash",
          role: "STUDENT",
          regNumber: `NC-${label}/${randomUUID()}`,
        },
        select: { id: true },
      });
      return user.id;
    }

    studentId = await makeStudent("main");
    otherId = await makeStudent("other");

    const plan = await db.studyPlan.create({
      data: {
        studentId,
        title: `${tag} plan`,
        startDate: new Date(),
        endDate: new Date(Date.now() + 7 * 86_400_000),
        activities: {
          create: [
            {
              title: "Due session",
              scheduledFor: new Date(Date.now() - min(2)),
              durationMinutes: 45,
              status: "PENDING",
              reminderEnabled: true,
              reminderAt: new Date(Date.now() - min(1)),
            },
            {
              title: "Future session",
              scheduledFor: new Date(Date.now() + min(60)),
              durationMinutes: 30,
              status: "PENDING",
              reminderEnabled: true,
              reminderAt: new Date(Date.now() + min(60)),
            },
          ],
        },
      },
      include: { activities: true },
    });

    planId = plan.id;
    dueActivityId = plan.activities[0].id;
    futureActivityId = plan.activities[1].id;
  });

  after(async () => {
    await db.notification.deleteMany({ where: { studentId: { in: [studentId, otherId] } } });
    await db.studyActivity.deleteMany({ where: { planId } });
    await db.studyPlan.deleteMany({ where: { id: planId } });
    await db.user.deleteMany({ where: { id: { in: [studentId, otherId] } } });
    await db.$disconnect();
  });

  it("raises one notification for the due reminder and none for the future one", async () => {
    const created = await raiseDueNotifications(studentId);
    assert.equal(created, 1);

    const rows = await db.notification.findMany({
      where: { studentId },
      select: { activityId: true, kind: true, body: true, href: true },
    });

    assert.equal(rows.length, 1);
    assert.equal(rows[0].activityId, dueActivityId);
    assert.equal(rows[0].kind, "STUDY_REMINDER");
    assert.match(rows[0].body, /45 min planned/);
    assert.equal(rows[0].href, `/planner?start=${dueActivityId}`);

    assert.equal(
      await db.notification.count({ where: { activityId: futureActivityId } }),
      0,
      "a reminder that is not due yet raises nothing",
    );
  });

  it("never raises a second notification for the same reminder", async () => {
    // Two poll ticks, the push scheduler and the open tab all call this.
    await raiseDueNotifications(studentId);
    await raiseDueNotifications(studentId);
    await raiseDueNotifications(studentId);

    const count = await db.notification.count({
      where: { studentId, activityId: dueActivityId },
    });
    assert.equal(count, 1);
  });

  it("does not raise for a reminder the student already acted on", async () => {
    const plan = await db.studyPlan.create({
      data: {
        studentId,
        title: `${tag} acted-on plan`,
        startDate: new Date(),
        endDate: new Date(Date.now() + 86_400_000),
        activities: {
          create: [
            {
              title: "Already timed session",
              scheduledFor: new Date(Date.now() - min(5)),
              durationMinutes: 30,
              status: "PENDING",
              reminderEnabled: true,
              reminderAt: new Date(Date.now() - min(4)),
              actualMinutes: 6,
            },
            {
              title: "Completed session",
              scheduledFor: new Date(Date.now() - min(5)),
              durationMinutes: 30,
              status: "DONE",
              reminderEnabled: true,
              reminderAt: new Date(Date.now() - min(4)),
            },
          ],
        },
      },
      include: { activities: true },
    });

    await raiseDueNotifications(studentId);

    for (const activity of plan.activities) {
      assert.equal(
        await db.notification.count({ where: { activityId: activity.id } }),
        0,
        `${activity.title} must not raise a notification`,
      );
    }

    await db.studyActivity.deleteMany({ where: { planId: plan.id } });
    await db.studyPlan.deleteMany({ where: { id: plan.id } });
  });

  it("reports the unread count for one student only", async () => {
    const mine = await loadNotificationCentre(studentId);
    const theirs = await loadNotificationCentre(otherId);

    assert.equal(mine.unread, 1);
    assert.equal(mine.items.length, 1);
    assert.equal(theirs.unread, 0);
    assert.equal(theirs.items.length, 0);
  });

  it("marks one notification read, once", async () => {
    const before = await loadNotificationCentre(studentId);
    const id = before.items[0].id;

    assert.equal(await markNotificationRead(studentId, id), true);

    const afterFirst = await loadNotificationCentre(studentId);
    assert.equal(afterFirst.unread, 0);
    const firstReadAt = afterFirst.items[0].readAt;
    assert.ok(firstReadAt);

    // Reading it again keeps the original read time instead of moving it.
    assert.equal(await markNotificationRead(studentId, id), true);
    const afterSecond = await loadNotificationCentre(studentId);
    assert.equal(afterSecond.items[0].readAt, firstReadAt);
  });

  it("marks all unread notifications read", async () => {
    await db.notification.updateMany({
      where: { studentId },
      data: { readAt: null },
    });

    const count = await markAllNotificationsRead(studentId);
    assert.equal(count, 1);
    assert.equal((await loadNotificationCentre(studentId)).unread, 0);
  });

  it("cannot read or change another student's notification", async () => {
    const mine = await loadNotificationCentre(studentId);
    const id = mine.items[0].id;

    // The other student's centre does not list it…
    const theirs = await loadNotificationCentre(otherId);
    assert.equal(
      theirs.items.some((item) => item.id === id),
      false,
    );

    // …and marking it read as that student matches nothing.
    assert.equal(await markNotificationRead(otherId, id), false);
    assert.equal(await markAllNotificationsRead(otherId), 0);

    // The owner's row is untouched by those attempts.
    const owner = await loadNotificationCentre(studentId);
    assert.ok(owner.items[0].readAt, "still read, as the owner left it");
  });

  it("raises nothing for another student's due reminder", async () => {
    // A due reminder belonging to the first student, seen through the second
    // student's raise: it must not create anything for either of them.
    await db.notification.deleteMany({ where: { studentId } });
    await db.studyActivity.update({
      where: { id: dueActivityId },
      data: { reminderAt: new Date(Date.now() - min(1)) },
    });

    const createdForOther = await raiseDueNotifications(otherId);
    assert.equal(createdForOther, 0);
    assert.equal(await db.notification.count({ where: { studentId: otherId } }), 0);

    const createdForOwner = await raiseDueNotifications(studentId);
    assert.equal(createdForOwner, 1);
    assert.equal(
      await db.notification.count({ where: { studentId, activityId: dueActivityId } }),
      1,
    );
  });
});
