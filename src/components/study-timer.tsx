"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Pause, Check, Timer, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { announceDataChanged } from "@/components/planner-auto-refresh";
import {
  formatStudyTime,
  liveSeconds,
  minutesBetween,
  stopRun,
  truncateToSecond,
} from "@/lib/study-timer";

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

/** On-screen clock. `mm:ss` under an hour, `h:mm:ss` above it. */
function formatClock(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
}

type StudyTimerProps = {
  activityId: string;
  /** Banked total from the database. */
  actualMinutes: number;
  timerRunning: boolean;
  /** Server timestamp for the run in progress, if any. */
  startedAt: string | null;
  /** Called with the server's value after every accepted change. */
  onUpdate?: (actualMinutes: number, status?: string) => void;
  /**
   * Fired when this widget starts a run, so the planner can retire a reminder
   * that has been acted on. Not fired when the run was already going.
   */
  onStarted?: () => void;
  className?: string;
};

type ServerActivity = {
  actualMinutes: number;
  status: string;
  timerRunning: boolean;
  startedAt: string | null;
};

export function StudyTimer({
  activityId,
  actualMinutes: serverActualMinutes,
  timerRunning: serverTimerRunning,
  startedAt: serverStartedAt,
  onUpdate,
  onStarted,
  className,
}: StudyTimerProps) {
  const [busy, setBusy] = useState<"start" | "stop" | "done" | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Optimistic overlay. `null` means "show whatever the server last told us",
  // which is the normal state; it is only set between a click and the response
  // so the button does not feel dead for a round trip.
  const [optimistic, setOptimistic] = useState<ServerActivity | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const view: ServerActivity = optimistic ?? {
    actualMinutes: serverActualMinutes,
    status: "PENDING",
    timerRunning: serverTimerRunning,
    startedAt: serverStartedAt,
  };

  const startedAtMs = view.startedAt ? new Date(view.startedAt).getTime() : null;
  const running = view.timerRunning && startedAtMs !== null;

  // The clock the student sees. It ticks for display only — no banked value is
  // ever derived from the number of ticks. `restartKey` restarts the interval at
  // the start of each run so the first tick lands on a whole second and the
  // display cannot drift a beat behind the real elapsed time.
  //
  // The first `nowMs` is set by `start()` at click time, so the effect only has
  // to keep it moving; it never has to seed state on mount.
  const restartKey = running ? view.startedAt : null;
  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(interval);
  }, [running, restartKey]);

  const displayedSeconds = liveSeconds({
    recordedMinutes: view.actualMinutes,
    startedAtMs,
    running,
    nowMs,
  });

  // Event handlers run outside render, so the click time is read here and
  // passed in. The render-time alternative — calling Date.now() while
  // computing the optimistic value — would be an impure render.
  const clockRef = useRef<number>(nowMs);

  /** Send intent, adopt the server's answer. */
  async function send(
    body: Record<string, unknown>,
    kind: "start" | "stop" | "done",
    optimisticView: ServerActivity,
  ) {
    setBusy(kind);
    setError(null);
    setOptimistic(optimisticView);

    try {
      const response = await fetch(`/api/activities/${activityId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const json = (await response.json()) as {
        activity?: ServerActivity;
        started?: boolean;
      };
      const activity = json.activity;

      if (activity) {
        setOptimistic({
          actualMinutes: activity.actualMinutes,
          status: activity.status,
          timerRunning: activity.timerRunning,
          startedAt: activity.startedAt,
        });
        onUpdate?.(activity.actualMinutes, activity.status);
        // Only a request that actually opened the run counts as "studying
        // started" — a click on an already-running session changes nothing.
        if (json.started) onStarted?.();
        if (kind === "stop" || kind === "done") {
          // Study time changed: the planner total and the dashboard's
          // "Time studied" both need re-reading from the server.
          announceDataChanged();
        }
      }
    } catch {
      // Revert to the last value the server actually confirmed.
      setOptimistic(null);
      setError("Not saved — check your connection.");
    } finally {
      setBusy(null);
    }
  }

  function start() {
    if (running || busy) return;
    const now = Date.now();
    clockRef.current = now;
    // Read the clock once, at the click, so the render that follows has a fixed
    // reference point instead of calling Date.now() mid-render.
    setNowMs(now);
    void send(
      { start: true },
      "start",
      {
        // Keep the banked total and only restart the clock — resuming must
        // continue from previously recorded time, never from zero.
        actualMinutes: view.actualMinutes,
        status: view.status,
        timerRunning: true,
        startedAt: new Date(truncateToSecond(now)).toISOString(),
      },
    );
  }

  const pause = () => {
    if (!running || busy) return;
    // Handler scope: the compiler cannot always prove a closure is not a
    // component here because it is nested under an early `return`.
    // eslint-disable-next-line react-hooks/purity -- event handler, not render
    const now = Date.now();
    const { actualMinutes } = stopRun({
      recordedMinutes: view.actualMinutes,
      startedAtMs,
      nowMs: now,
    });
    const onScreenMinutes = minutesBetween(startedAtMs, now);

    void send(
      // `knownMinutes` is the total on screen: the server only uses it to round
      // up to what the student already saw, never to invent extra time.
      { stop: true, knownMinutes: view.actualMinutes + onScreenMinutes },
      "stop",
      {
        actualMinutes,
        status: view.status,
        timerRunning: false,
        startedAt: null,
      },
    );
  };

  const complete = () => {
    if (busy) return;
    // eslint-disable-next-line react-hooks/purity -- event handler, not render
    const now = Date.now();
    const { actualMinutes } = running
      ? stopRun({
          recordedMinutes: view.actualMinutes,
          startedAtMs,
          nowMs: now,
          clampMs: true,
        })
      : { actualMinutes: view.actualMinutes };
    const onScreenMinutes = running
      ? view.actualMinutes + minutesBetween(startedAtMs, now)
      : view.actualMinutes;

    void send(
      { stop: true, status: "DONE", knownMinutes: onScreenMinutes },
      "done",
      {
        // Completing records the time actually studied — not `durationMinutes`.
        actualMinutes,
        status: "DONE",
        timerRunning: false,
        startedAt: null,
      },
    );
  };

  const done = view.status === "DONE";

  return (
    <div className={cn("flex flex-col items-end gap-0.5", className)}>
      <div className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5">
        <Timer
          size={13}
          className={running ? "text-brand" : "text-muted"}
          aria-hidden
        />
        <span
          data-testid={`timer-clock-${activityId}`}
          data-timer-running={running ? "true" : "false"}
          className={cn(
            "min-w-[46px] font-mono text-[12.5px] tabular-nums",
            running ? "text-brand-dark" : "text-ink",
          )}
          title={`${formatStudyTime(view.actualMinutes)} banked`}
        >
          {formatClock(displayedSeconds)}
        </span>

        <div className="flex items-center gap-0.5">
          {!running ? (
            <button
              type="button"
              onClick={start}
              disabled={busy !== null || done}
              aria-label="Start timer"
              data-testid={`timer-start-${activityId}`}
              title="Start timer"
              className="rounded-md p-1.5 text-ink transition-colors hover:bg-surface-muted disabled:opacity-40"
            >
              {busy === "start" ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <Play size={12} />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={pause}
              disabled={busy !== null}
              aria-label="Pause timer"
              data-testid={`timer-pause-${activityId}`}
              title="Pause timer and save the time studied"
              className="rounded-md p-1.5 text-ink transition-colors hover:bg-surface-muted disabled:opacity-40"
            >
              {busy === "stop" ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <Pause size={12} />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={complete}
            disabled={busy !== null || done}
            aria-label="Complete session"
            data-testid={`timer-complete-${activityId}`}
            title="Complete session"
            className="rounded-md p-1.5 text-ink transition-colors hover:bg-emerald-soft hover:text-emerald disabled:opacity-40"
          >
            {busy === "done" ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <Check size={12} />
            )}
          </button>
        </div>
      </div>

      {error ? (
        <span role="alert" className="text-[10px] text-rose">
          {error}
        </span>
      ) : null}
    </div>
  );
}
