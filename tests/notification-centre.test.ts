import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  NOTIFICATION_WINDOW_MS,
  buildNotificationBody,
  countUnread,
  formatReminderTime,
  notificationForActivity,
  type NotificationCandidate,
} from "../src/lib/notification-centre";

/**
 * The rules behind the in-app notification centre.
 *
 * These decide when a reminder becomes a notification, what it says, and when
 * it must not be raised at all — so they are tested without a browser, a
 * database or a clock.
 */

const T0 = Date.UTC(2026, 10, 29, 9, 0, 0);
const now = new Date(T0);
const min = (n: number) => n * 60_000;

function candidate(overrides: Partial<NotificationCandidate> = {}): NotificationCandidate {
  return {
    id: "activity-1",
    studentId: "student-1",
    title: "Graph traversal practice",
    scheduledFor: new Date(T0 - min(1)).toISOString(),
    status: "PENDING",
    durationMinutes: 45,
    reminderEnabled: true,
    reminderAt: new Date(T0 - min(1)).toISOString(),
    reminderNotified: false,
    timerRunning: false,
    actualMinutes: 0,
    courseCode: "BBICT2104",
    ...overrides,
  };
}

describe("When a reminder becomes an in-app notification", () => {
  it("raises one for a reminder whose time has arrived", () => {
    const draft = notificationForActivity(candidate(), now);

    assert.ok(draft);
    assert.equal(draft.kind, "STUDY_REMINDER");
    assert.equal(draft.studentId, "student-1");
    assert.equal(draft.activityId, "activity-1");
    assert.equal(draft.title, "Graph traversal practice");
    assert.equal(draft.href, "/planner?start=activity-1");
  });

  it("does not raise one before the reminder is due", () => {
    const draft = notificationForActivity(
      candidate({ reminderAt: new Date(T0 + min(5)).toISOString() }),
      now,
    );
    assert.equal(draft, null);
  });

  it("does not raise one for a session with no reminder enabled", () => {
    assert.equal(
      notificationForActivity(candidate({ reminderEnabled: false }), now),
      null,
    );
    assert.equal(notificationForActivity(candidate({ reminderAt: null }), now), null);
  });

  it("does not raise one for a completed or skipped session", () => {
    assert.equal(notificationForActivity(candidate({ status: "DONE" }), now), null);
    assert.equal(
      notificationForActivity(candidate({ status: "SKIPPED" }), now),
      null,
    );
  });

  it("does not raise one for a reminder the student already acted on", () => {
    // The timer is running: they are studying it right now.
    assert.equal(
      notificationForActivity(candidate({ timerRunning: true }), now),
      null,
    );
    // Time has already been banked for it.
    assert.equal(
      notificationForActivity(candidate({ actualMinutes: 12 }), now),
      null,
    );
  });

  it("does not raise one for a reminder older than the window", () => {
    const stale = new Date(T0 - NOTIFICATION_WINDOW_MS - min(1)).toISOString();
    assert.equal(
      notificationForActivity(candidate({ reminderAt: stale }), now),
      null,
    );
  });

  it("raises the same notification whatever the delivery flags say", () => {
    // The browser path may have already pushed it (reminderNotified true), or
    // the browser may have refused to show anything at all. The bell is not
    // tied to either: it is decided by the reminder's own time and state.
    const pushed = notificationForActivity(candidate({ reminderNotified: true }), now);
    const notPushed = notificationForActivity(candidate({ reminderNotified: false }), now);

    assert.ok(pushed);
    assert.ok(notPushed);
    assert.deepEqual(pushed, notPushed);
  });
});

describe("What the notification says", () => {
  it("carries the session, time and planned duration", () => {
    const body = buildNotificationBody(candidate());

    assert.match(body, /BBICT2104/);
    assert.match(body, /45 min planned/);
    assert.match(body, /scheduled for \d{2}:\d{2}/);
  });

  it("leaves out the parts the session does not have", () => {
    const body = buildNotificationBody(
      candidate({ courseCode: null, durationMinutes: 0 }),
    );

    assert.doesNotMatch(body, /min planned/);
    assert.doesNotMatch(body, /null|undefined/);
    assert.match(body, /scheduled for/);
  });

  it("still says something when nothing else is known", () => {
    const body = buildNotificationBody(
      candidate({ courseCode: null, durationMinutes: null, scheduledFor: "not-a-date" }),
    );
    assert.equal(body, "Your scheduled study session is due now.");
  });

  it("formats a reminder time on the student's clock", () => {
    assert.equal(formatReminderTime("2026-11-29T14:05:00"), "14:05");
    assert.equal(formatReminderTime(null), null);
    assert.equal(formatReminderTime("nonsense"), null);
  });
});

describe("The unread badge", () => {
  it("counts only unread notifications", () => {
    assert.equal(
      countUnread([
        { readAt: null },
        { readAt: "2026-11-29T09:00:00.000Z" },
        { readAt: null },
      ]),
      2,
    );
  });

  it("is zero for an empty list", () => {
    assert.equal(countUnread([]), 0);
  });
});
