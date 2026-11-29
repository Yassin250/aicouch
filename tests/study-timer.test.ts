import "./setup";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  MAX_TIMER_RUN_MS,
  closeStaleRun,
  formatStudyTime,
  isRunExpired,
  liveSeconds,
  minutesBetween,
  secondsBetween,
  shouldCloseRun,
  stopRun,
  truncateToSecond,
} from "../src/lib/study-timer";

const T0 = Date.UTC(2026, 10, 29, 9, 0, 0);
const sec = (n: number) => n * 1000;
const min = (n: number) => n * 60_000;

describe("study timer arithmetic", () => {
  it("measures elapsed time from timestamps", () => {
    assert.equal(secondsBetween(T0, T0 + sec(90)), 90);
    assert.equal(minutesBetween(T0, T0 + min(25)), 25);
  });

  it("rounds elapsed minutes down, so a short run banks nothing", () => {
    // 59.9 seconds is 0 minutes, not 1.
    assert.equal(minutesBetween(T0, T0 + sec(59) + 900), 0);
    assert.equal(minutesBetween(T0, T0 + min(1) - 1), 0);
    assert.equal(minutesBetween(T0, T0 + min(1)), 1);
    assert.equal(minutesBetween(T0, T0 + min(25) + sec(59)), 25);
  });

  it("never returns a negative duration when the clock jumps back", () => {
    assert.equal(secondsBetween(T0, T0 - sec(30)), 0);
    assert.equal(minutesBetween(T0, T0 - min(5)), 0);
  });

  it("returns zero for a missing start time", () => {
    assert.equal(secondsBetween(null, T0), 0);
    assert.equal(minutesBetween(null, T0), 0);
  });

  it("truncates to whole seconds so client and server agree", () => {
    assert.equal(truncateToSecond(T0 + 1999), T0 + 1000);
    // Same wall-clock second expressed two ways (client ms vs server ms):
    // both must measure the same elapsed time.
    const clientMs = T0 + sec(60) + 100;
    const serverMs = T0 + sec(60) + 900;
    assert.equal(secondsBetween(T0, clientMs), 60);
    assert.equal(secondsBetween(T0, serverMs), 60);
  });

  it("reports a live clock while running and a frozen total while paused", () => {
    const running = liveSeconds({
      recordedMinutes: 10,
      startedAtMs: T0,
      running: true,
      nowMs: T0 + sec(30),
    });
    assert.equal(running, 10 * 60 + 30);

    const paused = liveSeconds({
      recordedMinutes: 10,
      startedAtMs: T0,
      running: false,
      nowMs: T0 + sec(30),
    });
    assert.equal(paused, 600);
  });

  it("continues from previously recorded time when resumed", () => {
    // 12 minutes already banked, then a second run of 3 minutes.
    const resumed = stopRun({
      recordedMinutes: 12,
      startedAtMs: T0,
      nowMs: T0 + min(3),
    });
    assert.equal(resumed.actualMinutes, 15);
    assert.equal(resumed.gainedSeconds, 180);
  });

  it("adds successive runs instead of replacing the total", () => {
    let recorded = 0;
    for (const duration of [25, 40, 15]) {
      const start = T0;
      const stop = stopRun({
        recordedMinutes: recorded,
        startedAtMs: start,
        nowMs: start + min(duration),
      });
      recorded = stop.actualMinutes;
    }
    assert.equal(recorded, 80); // 1h 20m
    assert.equal(formatStudyTime(recorded), "1h 20m");
  });

  it("keeps a paused run when it is stopped again", () => {
    const again = stopRun({ recordedMinutes: 40, startedAtMs: null, nowMs: T0 });
    assert.equal(again.actualMinutes, 40);
    assert.equal(again.gainedSeconds, 0);
  });

  it("clamps a completed run that lasted under a minute", () => {
    const instant = stopRun({
      recordedMinutes: 0,
      startedAtMs: T0,
      nowMs: T0 + sec(2),
      clampMs: true,
    });
    assert.equal(instant.actualMinutes, 0);

    const real = stopRun({
      recordedMinutes: 0,
      startedAtMs: T0,
      nowMs: T0 + min(12),
      clampMs: true,
    });
    assert.equal(real.actualMinutes, 12);
  });

  it("formats minutes the way the dashboard and planner show them", () => {
    assert.equal(formatStudyTime(0), "0m");
    assert.equal(formatStudyTime(25), "25m");
    assert.equal(formatStudyTime(60), "1h 0m");
    assert.equal(formatStudyTime(80), "1h 20m");
    assert.equal(formatStudyTime(125), "2h 5m");
  });

  it("detects an abandoned timer run", () => {
    assert.equal(isRunExpired(T0, T0 + min(59)), false);
    assert.equal(isRunExpired(T0, T0 + MAX_TIMER_RUN_MS + 1), true);
    assert.equal(isRunExpired(null, T0), false);
  });

  it("only closes runs on sessions that are still open", () => {
    const base = {
      status: "PENDING",
      actualMinutes: 0,
      timerRunning: true,
      startedAt: new Date(T0),
    };
    const longAfter = T0 + MAX_TIMER_RUN_MS + min(60);

    assert.equal(shouldCloseRun(base, longAfter), true);
    // A completed session has already banked its time; re-closing it would be
    // an overwrite.
    assert.equal(shouldCloseRun({ ...base, status: "DONE" }, longAfter), false);
    // Not running: nothing to close.
    assert.equal(shouldCloseRun({ ...base, timerRunning: false }, longAfter), false);
    // Within the window: still a legitimate run in progress.
    assert.equal(shouldCloseRun(base, T0 + min(30)), false);
  });

  it("caps an abandoned run instead of banking the whole gap", () => {
    const started = new Date(T0);
    const closed = closeStaleRun(
      {
        status: "PENDING",
        actualMinutes: 5,
        timerRunning: true,
        startedAt: started,
      },
      T0 + MAX_TIMER_RUN_MS + min(600),
    );

    assert.ok(closed);
    assert.equal(closed!.actualMinutes, 5 + 360); // 6 h cap, plus the 5 already banked
    assert.equal(closed!.startedAt.getTime(), T0 + MAX_TIMER_RUN_MS);
  });

  it("returns null from closeStaleRun when there is nothing to close", () => {
    assert.equal(
      closeStaleRun(
        { status: "PENDING", actualMinutes: 0, timerRunning: false, startedAt: null },
        T0,
      ),
      null,
    );
  });
});
