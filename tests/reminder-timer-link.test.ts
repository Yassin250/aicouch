import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  buildActivityUpdate,
  type TimerRow,
} from "../src/lib/activity-update";
import { getReminderStatus } from "../src/lib/reminder-state";

/**
 * The rules that connect a study reminder to the study timer.
 *
 * These are the pure functions the two routes (PATCH /api/activities/:id and
 * POST /api/activities/:id/start) both use, so a reminder's "Start studying"
 * cannot behave differently from the planner's play button.
 */

const T0 = Date.UTC(2026, 10, 29, 9, 0, 0);
const min = (n: number) => n * 60_000;
const now = new Date(T0);

function row(overrides: Partial<TimerRow> = {}): TimerRow {
  return {
    id: "activity-1",
    status: "PENDING",
    actualMinutes: 0,
    startedAt: null,
    timerRunning: false,
    ...overrides,
  };
}

describe("Starting a planned session", () => {
  it("starts the run on the existing session and records no time yet", () => {
    const { data, started } = buildActivityUpdate(row(), { start: true }, now);

    assert.equal(started, true);
    assert.equal(data.timerRunning, true);
    assert.equal(data.startedAt?.getTime(), T0);
    // Planned duration is an intention: starting is not studying.
    assert.equal(data.actualMinutes, 0);
  });

  it("does not restart a run that is already going", () => {
    const running = row({
      timerRunning: true,
      startedAt: new Date(T0 - min(12)),
      actualMinutes: 3,
    });

    const { data, started, banked } = buildActivityUpdate(
      running,
      { start: true },
      now,
    );

    assert.equal(started, false, "a second start must not open a new run");
    assert.equal(banked, false);
    assert.equal(data.startedAt?.getTime(), T0 - min(12));
    assert.equal(data.actualMinutes, 3);
  });

  it("does not restart a completed session", () => {
    const done = row({
      status: "DONE",
      actualMinutes: 25,
      timerRunning: false,
      startedAt: null,
    });

    const { data, started } = buildActivityUpdate(done, { start: true }, now);

    assert.equal(started, false);
    assert.equal(data.timerRunning, false);
    assert.equal(data.actualMinutes, 25);
  });

  it("resumes a paused session from the time already recorded", () => {
    const paused = row({ actualMinutes: 18, timerRunning: false });

    const started = buildActivityUpdate(paused, { start: true }, now);
    assert.equal(started.data.actualMinutes, 18, "resuming keeps the total");

    const stopped = buildActivityUpdate(
      { ...paused, timerRunning: true, startedAt: new Date(T0) },
      { stop: true },
      new Date(T0 + min(7)),
    );

    assert.equal(stopped.data.actualMinutes, 25, "18 banked + 7 resumed");
    assert.equal(stopped.data.timerRunning, false);
    assert.equal(stopped.data.startedAt, null);
  });

  it("banks paused time without counting the pause itself", () => {
    // Run 10 minutes, pause, then pause again 40 minutes later: the second
    // pause has nothing running, so it adds nothing.
    const afterFirst = buildActivityUpdate(
      row({ timerRunning: true, startedAt: new Date(T0) }),
      { stop: true },
      new Date(T0 + min(10)),
    );
    assert.equal(afterFirst.data.actualMinutes, 10);

    const afterSecond = buildActivityUpdate(
      row({ actualMinutes: 10, timerRunning: false, startedAt: null }),
      { stop: true },
      new Date(T0 + min(50)),
    );
    assert.equal(afterSecond.data.actualMinutes, 10);
    assert.equal(afterSecond.banked, false);
  });

  it("keeps completion idempotent", () => {
    const first = buildActivityUpdate(
      row({ timerRunning: true, startedAt: new Date(T0) }),
      { stop: true, status: "DONE", knownMinutes: 20 },
      new Date(T0 + min(20)),
    );
    assert.equal(first.data.status, "DONE");
    assert.equal(first.data.actualMinutes, 20);
    assert.equal(first.data.reminderEnabled, false, "the reminder is retired");

    // The same request replayed: nothing is running any more, so the total is
    // exactly what was already banked.
    const second = buildActivityUpdate(
      row({ status: "DONE", actualMinutes: 20, timerRunning: false }),
      { stop: true, status: "DONE", knownMinutes: 20 },
      new Date(T0 + min(21)),
    );
    assert.equal(second.data.actualMinutes, 20);
    assert.equal(second.banked, false);
  });

  it("never turns the planned duration into studied time", () => {
    const completed = buildActivityUpdate(
      row({ timerRunning: false, actualMinutes: 0 }),
      { status: "DONE" },
      now,
    );

    assert.equal(completed.data.status, "DONE");
    assert.equal(completed.data.actualMinutes, 0);
  });

  it("ignores a client total that the timestamps cannot justify", () => {
    const { data } = buildActivityUpdate(
      row({ timerRunning: true, startedAt: new Date(T0) }),
      { stop: true, knownMinutes: 999 },
      new Date(T0 + min(2)),
    );

    // 2 minutes elapsed, so the ceiling is 2 + 1 minutes — never 999.
    assert.equal(data.actualMinutes, 3);
  });
});

describe("A reminder and its timer", () => {
  const due = {
    id: "a1",
    scheduledFor: new Date(T0 - min(5)).toISOString(),
    status: "PENDING",
    reminderEnabled: true,
    reminderAt: new Date(T0 - min(5)).toISOString(),
    reminderNotified: true,
  };

  it("is not counted as study time just because it is due", () => {
    const status = getReminderStatus(due, now);

    assert.equal(status.card, "DUE_NOW");
    assert.equal(status.reminderHandled, false);
    assert.equal(
      buildActivityUpdate(row(), {}, now).data.actualMinutes,
      0,
      "reading a due reminder must not write time",
    );
  });

  it("counts as handled once the timer is running", () => {
    const status = getReminderStatus(
      { ...due, timerRunning: true, actualMinutes: 0 },
      now,
    );

    assert.equal(status.reminderHandled, true);
    // It is still due — the card must not silently move back to Upcoming.
    assert.equal(status.card, "DUE_NOW");
  });

  it("counts as handled once time has been banked", () => {
    const status = getReminderStatus(
      { ...due, timerRunning: false, actualMinutes: 4 },
      now,
    );

    assert.equal(status.reminderHandled, true);
  });

  it("is still an open reminder when nothing has started", () => {
    const status = getReminderStatus(
      { ...due, timerRunning: false, actualMinutes: 0 },
      now,
    );

    assert.equal(status.reminderHandled, false);
  });
});
