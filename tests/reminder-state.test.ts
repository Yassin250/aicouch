import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  getReminderStatus,
  groupByReminderState,
  nextTransitionAt,
  pendingRemindersForDevice,
} from "../src/lib/reminder-state";

const NOW = new Date("2026-11-29T10:00:00.000Z");
const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000).toISOString();
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();

function activity(overrides: Record<string, unknown> = {}) {
  return {
    id: "a1",
    title: "Study session",
    scheduledFor: days(3),
    status: "PENDING",
    reminderEnabled: false,
    reminderAt: null,
    reminderNotified: false,
    ...overrides,
  };
}

describe("Reminder card state", () => {
  it("is Upcoming before the reminder time", () => {
    const status = getReminderStatus(
      activity({
        scheduledFor: minutes(120),
        reminderEnabled: true,
        reminderAt: minutes(60),
      }),
      NOW,
    );

    assert.equal(status.card, "UPCOMING");
    assert.equal(status.label, "Upcoming");
    assert.equal(status.reminderDue, false);
    assert.equal(status.reminderFired, false);
  });

  it("becomes Due now at exactly the reminder time", () => {
    const justBefore = getReminderStatus(
      activity({ reminderEnabled: true, reminderAt: minutes(0.01) }),
      NOW,
    );
    const atTheMoment = getReminderStatus(
      activity({ reminderEnabled: true, reminderAt: minutes(0) }),
      NOW,
    );

    assert.equal(justBefore.card, "UPCOMING");
    assert.equal(atTheMoment.card, "DUE_NOW");
    assert.equal(atTheMoment.label, "Due now");
    assert.equal(atTheMoment.reminderDue, true);
  });

  it("stays Due now after delivery and marks the reminder as fired", () => {
    const status = getReminderStatus(
      activity({
        reminderEnabled: true,
        reminderAt: minutes(-5),
        reminderNotified: true,
      }),
      NOW,
    );

    assert.equal(status.card, "DUE_NOW");
    assert.equal(status.reminderDue, true);
    assert.equal(status.reminderFired, true);
    assert.equal(status.minutesLate, 5);
  });

  it("is Due now once the scheduled time passes even with no reminder", () => {
    const status = getReminderStatus(
      activity({ scheduledFor: minutes(-1), reminderEnabled: false }),
      NOW,
    );

    assert.equal(status.card, "DUE_NOW");
    assert.equal(status.reminderDue, false);
  });

  it("is Completed — and never Due now — for a done session", () => {
    const status = getReminderStatus(
      activity({
        status: "DONE",
        scheduledFor: minutes(-90),
        reminderEnabled: true,
        reminderAt: minutes(-60),
        reminderNotified: true,
      }),
      NOW,
    );

    assert.equal(status.card, "COMPLETED");
    assert.equal(status.label, "Completed");
  });

  it("ignores a reminder time when the reminder is disabled", () => {
    const status = getReminderStatus(
      activity({
        scheduledFor: days(1),
        reminderEnabled: false,
        reminderAt: minutes(-30),
      }),
      NOW,
    );

    assert.equal(status.card, "UPCOMING");
    assert.equal(status.reminderDue, false);
  });

  it("treats an unparseable date as no reminder rather than crashing", () => {
    const status = getReminderStatus(
      activity({ scheduledFor: "not-a-date", reminderEnabled: true, reminderAt: "also-bad" }),
      NOW,
    );

    assert.equal(status.reminderDue, false);
    assert.equal(status.card, "UPCOMING");
  });
});

describe("Timeline grouping", () => {
  it("puts each activity in exactly one section", () => {
    const items = [
      activity({ id: "done", status: "DONE", scheduledFor: days(-1) }),
      activity({ id: "due", scheduledFor: minutes(-10) }),
      activity({ id: "later", scheduledFor: minutes(90) }),
      activity({
        id: "reminded",
        scheduledFor: minutes(180),
        reminderEnabled: true,
        reminderAt: minutes(-1),
      }),
    ];

    const grouped = groupByReminderState(items, NOW);

    assert.deepEqual(grouped.completed.map((a) => a.id), ["done"]);
    assert.deepEqual(grouped.dueNow.map((a) => a.id), ["due", "reminded"]);
    assert.deepEqual(grouped.upcoming.map((a) => a.id), ["later"]);
    assert.equal(
      grouped.upcoming.length + grouped.dueNow.length + grouped.completed.length,
      items.length,
    );
  });

  it("sorts every section by scheduled time", () => {
    const grouped = groupByReminderState(
      [
        activity({ id: "b", scheduledFor: minutes(120) }),
        activity({ id: "a", scheduledFor: minutes(30) }),
      ],
      NOW,
    );
    assert.deepEqual(grouped.upcoming.map((a) => a.id), ["a", "b"]);
  });
});

describe("Next scheduled transition", () => {
  it("returns the soonest future moment, reminder or session", () => {
    const next = nextTransitionAt(
      [
        activity({ id: "a", scheduledFor: minutes(90), reminderEnabled: true, reminderAt: minutes(45) }),
        activity({ id: "b", scheduledFor: minutes(30) }),
      ],
      NOW,
    );

    assert.equal(next?.toISOString(), minutes(30));
  });

  it("returns null when nothing is pending", () => {
    const next = nextTransitionAt(
      [activity({ id: "a", scheduledFor: minutes(10) })],
      new Date(NOW.getTime() + 60 * 60_000),
    );
    assert.equal(next, null);
  });
});

describe("Per-device pending reminders", () => {
  it("selects a due, enabled reminder that this device has not shown", () => {
    const pending = pendingRemindersForDevice(
      [
        activity({
          id: "due",
          scheduledFor: minutes(60),
          reminderEnabled: true,
          reminderAt: minutes(-1),
        }),
      ],
      [],
      NOW,
    );

    assert.deepEqual(pending.map((a) => a.id), ["due"]);
  });

  it("does not repeat a reminder already shown on this device", () => {
    const pending = pendingRemindersForDevice(
      [
        activity({
          id: "due",
          reminderEnabled: true,
          reminderAt: minutes(-1),
        }),
      ],
      ["due"],
      NOW,
    );

    assert.equal(pending.length, 0);
  });

  it("skips reminders that are not due yet or already completed", () => {
    const pending = pendingRemindersForDevice(
      [
        activity({ id: "later", reminderEnabled: true, reminderAt: minutes(30) }),
        activity({ id: "done", status: "DONE", reminderEnabled: true, reminderAt: minutes(-5) }),
        activity({ id: "off", reminderEnabled: false, reminderAt: minutes(-5) }),
      ],
      [],
      NOW,
    );

    assert.equal(pending.length, 0);
  });

  it("gives up retrying after the device window", () => {
    const pending = pendingRemindersForDevice(
      [
        activity({
          id: "old",
          reminderEnabled: true,
          reminderAt: minutes(-30),
        }),
      ],
      [],
      NOW,
    );

    assert.equal(pending.length, 0, "a 30 minute old reminder is not re-shown");
  });

  it("does not re-show a reminder the push service already delivered", () => {
    const pending = pendingRemindersForDevice(
      [
        activity({
          id: "pushed",
          reminderEnabled: true,
          reminderAt: minutes(-2),
          reminderNotified: true,
          reminderLastNotifiedAt: minutes(-2),
        }),
      ],
      [],
      NOW,
    );

    assert.equal(pending.length, 0);
  });
});
