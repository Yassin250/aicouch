"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, BellRing, Clock, Check, Loader2, Play } from "lucide-react";

import { cn, formatDateTime } from "@/lib/utils";
import { formatStudyTime } from "@/lib/study-timer";
import {
  getReminderStatus,
  groupByReminderState,
  nextTransitionAt,
  type ReminderStatus,
} from "@/lib/reminder-state";
import { ReminderDialog } from "@/components/reminder-dialog";
import { StudyTimer } from "@/components/study-timer";
import { announceDataChanged } from "@/components/planner-auto-refresh";

type TimelineActivity = {
  id: string;
  title: string;
  scheduledFor: string;
  durationMinutes: number;
  status: string;
  courseCode?: string | null;
  reminderEnabled?: boolean;
  reminderAt?: string | null;
  reminderNotified?: boolean;
  reminderLastNotifiedAt?: string | null;
  actualMinutes?: number;
  timerRunning?: boolean;
  startedAt?: string | null;
};

function timeLabel(date: Date) {
  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** The badge on the card. This is the single place that says whether a
 *  reminder is waiting, due, or already fired — it is derived from
 *  `reminderAt`, never from the scheduled time or the section it sits in. */
function ReminderBadge({ status }: { status: ReminderStatus }) {
  if (status.reminderFired) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-line bg-surface-muted px-1.5 py-0.5 text-[9.5px] font-medium text-muted">
        <Bell size={9} />
        Reminder fired
      </span>
    );
  }

  if (status.reminderDue) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-brand bg-brand px-1.5 py-0.5 text-[9.5px] font-semibold text-white">
        <BellRing size={9} />
        Reminder due now
      </span>
    );
  }

  if (status.card === "COMPLETED") return null;

  return (
    <span className="inline-flex items-center gap-1 rounded border border-brand-ring bg-brand-soft px-1.5 py-0.5 text-[9.5px] font-medium text-brand-dark">
      <Bell size={9} />
      Reminder set
    </span>
  );
}

type ReminderButtonProps = {
  activity: TimelineActivity;
  open: boolean;
  setOpen: (open: boolean) => void;
  onChange: () => void;
  onStartStudying: () => Promise<boolean>;
};

function ReminderButton({
  activity,
  open,
  setOpen,
  onChange,
  onStartStudying,
}: ReminderButtonProps) {
  const title = activity.reminderEnabled && activity.reminderAt
    ? `Reminder set for ${formatDateTime(new Date(activity.reminderAt))}`
    : "Set a study reminder";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={title}
        aria-label={title}
        className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface-muted"
      >
        {activity.reminderEnabled ? (
          <Bell size={13} className="text-brand" />
        ) : (
          <Bell size={13} />
        )}
      </button>
      <ReminderDialog
        activity={{
          id: activity.id,
          title: activity.title,
          status: activity.status,
          reminderEnabled: activity.reminderEnabled ?? false,
          reminderAt: activity.reminderAt ?? null,
          reminderNotified: activity.reminderNotified ?? false,
          durationMinutes: activity.durationMinutes,
          timerRunning: activity.timerRunning ?? false,
        }}
        open={open}
        onClose={() => setOpen(false)}
        onChange={onChange}
        onStartStudying={onStartStudying}
      />
    </>
  );
}

type StudyTimelineProps = {
  activities: TimelineActivity[];
};

export function StudyTimeline({
  activities: initialActivities,
}: StudyTimelineProps) {
  const [items, setItems] = useState(initialActivities);
  const [now, setNow] = useState(() => new Date());
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [dialogId, setDialogId] = useState<string | null>(null);
  // Bumped when a run is started from outside the timer widget, so that
  // widget re-reads the run the server just opened (see startStudying).
  const [timerKey, setTimerKey] = useState<Record<string, number>>({});

  // Adopt fresh server data (after a router.refresh) without discarding the
  // optimistic state of an in-flight toggle. Adjusting state during render is
  // the documented React pattern for "props changed" — an effect here would
  // render once with stale rows and then cascade a second render.
  const [adoptedSource, setAdoptedSource] = useState(initialActivities);
  if (adoptedSource !== initialActivities) {
    setAdoptedSource(initialActivities);
    if (!pendingId) setItems(initialActivities);
  }

  // Live clock. Re-renders once a second so a card moves to "Due now" at the
  // exact moment its time arrives, with no refresh and no navigation.
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  // Fetch from the server at the transition instant and shortly after, so the
  // reminder-notified flag and timer totals follow the clock.
  useEffect(() => {
    const upcoming = nextTransitionAt(items, now);
    if (!upcoming) return;

    const delay = Math.min(Math.max(upcoming.getTime() - Date.now(), 0) + 400, 2 ** 31 - 1);
    const timeout = setTimeout(async () => {
      try {
        const response = await fetch("/api/activities", { cache: "no-store" });
        if (!response.ok) return;
        const json = await response.json();
        if (Array.isArray(json.activities)) setItems(json.activities);
      } catch {
        // The auto-refresh timer will catch up.
      }
    }, delay);

    return () => clearTimeout(timeout);
  }, [items, now]);

  const grouped = useMemo(
    () => groupByReminderState(items, now),
    [items, now],
  );

  async function toggle(activity: TimelineActivity) {
    const nextStatus = activity.status === "DONE" ? "PENDING" : "DONE";

    setPendingId(activity.id);
    setItems((current) =>
      current.map((item) =>
        item.id === activity.id ? { ...item, status: nextStatus } : item,
      ),
    );

    try {
      const response = await fetch(`/api/activities/${activity.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (!response.ok) {
        setItems(initialActivities);
      } else {
        // Completed sessions change the dashboard counts and study time.
        announceDataChanged();
      }
    } catch {
      setItems(initialActivities);
    } finally {
      setPendingId(null);
    }
  }

  function onChange() {
    // Reminder edited: refresh the list we own and tell the dashboard.
    void (async () => {
      try {
        const response = await fetch("/api/activities", { cache: "no-store" });
        if (response.ok) {
          const json = await response.json();
          if (Array.isArray(json.activities)) setItems(json.activities);
        }
      } catch {
        // Ignore: the periodic refresh will pick it up.
      }
    })();
    announceDataChanged();
  }

  /**
   * The timer has already saved to the server and handed back the value it
   * got. Write that into our own rows immediately — the planner column and the
   * "Time studied" card must move on the same tick as the timer, not one poll
   * later — then ask the server components to re-read everything.
   */
  function onTimerUpdate(id: string, actualMinutes: number, status?: string) {
    setItems((current) =>
      current.map((item) =>
        item.id === id
          ? { ...item, actualMinutes, status: status ?? item.status }
          : item,
      ),
    );
    announceDataChanged();

    // Re-read the authoritative row (startedAt / timerRunning live only on the
    // server). Use the timeline endpoint's own payload rather than the page
    // props, so a paused run keeps its banked total in this list.
    void (async () => {
      try {
        const response = await fetch("/api/activities", { cache: "no-store" });
        if (!response.ok) return;
        const json = await response.json();
        if (Array.isArray(json.activities)) setItems(json.activities);
      } catch {
        // The optimistic value above is already on screen.
      }
    })();
  }

  /**
   * Start studying from a reminder or from a "Due now" card.
   *
   * This is the same timer the row's play button drives — it asks the server to
   * open the run for this activity, then adopts the authoritative row. A run
   * that is already going is left alone by the server, so a second click (or a
   * second tab) can never open a second session or reset the elapsed time.
   */
  async function startStudying(activity: TimelineActivity): Promise<boolean> {
    if (activity.status === "DONE" || activity.timerRunning) return true;

    setPendingId(activity.id);
    try {
      const response = await fetch(`/api/activities/${activity.id}/start`, {
        method: "POST",
      });
      if (!response.ok) return false;

      const json = (await response.json()) as {
        activity?: {
          actualMinutes: number;
          status: string;
          timerRunning: boolean;
          startedAt: string | null;
        };
      };
      if (!json.activity) return false;

      // The row itself must know the run has started, or its timer keeps
      // showing the play button while the server is counting. The timer only
      // reads its own props for the first render, so adopt the saved row here
      // and give it a fresh key: the clock then starts from the server's
      // timestamp instead of from zero.
      setItems((current) =>
        current.map((item) =>
          item.id === activity.id
            ? {
                ...item,
                actualMinutes: json.activity!.actualMinutes,
                status: json.activity!.status,
                timerRunning: json.activity!.timerRunning,
                startedAt: json.activity!.startedAt,
              }
            : item,
        ),
      );
      setTimerKey((current) => ({ ...current, [activity.id]: (current[activity.id] ?? 0) + 1 }));
      announceDataChanged();
      return true;
    } catch {
      return false;
    } finally {
      setPendingId(null);
    }
  }

  const sectionProps = {
    pendingId,
    setDialogId,
    dialogId,
    toggle,
    onChange,
    onTimerUpdate,
    startStudying,
    timerKey,
    now,
  };

  return (
    <div className="space-y-1" data-testid="study-timeline">
      {grouped.dueNow.length > 0 ? (
        <>
          <div className="mb-1 flex items-center gap-2">
            <span className="h-px flex-1 bg-line" />
            <span className="rounded border border-brand-ring bg-brand-soft/50 px-2 text-[10px] font-semibold tracking-wider text-brand">
              Due now
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>
          {grouped.dueNow.map((activity) => (
            <TimelineRow key={activity.id} activity={activity} {...sectionProps} />
          ))}
        </>
      ) : null}

      <div className="mb-1 flex items-center gap-2">
        <span className="h-px flex-1 bg-line" />
        <span className="px-2 text-[10px] font-semibold tracking-wider text-muted uppercase">
          Upcoming
        </span>
        <span className="h-px flex-1 bg-line" />
      </div>

      {grouped.upcoming.length ? (
        grouped.upcoming.map((activity) => (
          <TimelineRow key={activity.id} activity={activity} {...sectionProps} />
        ))
      ) : (
        <p className="py-3 pl-8 text-[12px] text-muted">
          Nothing upcoming — every scheduled session is done.
        </p>
      )}

      {grouped.completed.length > 0 ? (
        <>
          <div className="mt-2 mb-1 flex items-center gap-2">
            <span className="h-px flex-1 bg-line" />
            <span className="rounded border border-line bg-surface-muted/50 px-2 text-[10px] font-semibold tracking-wider text-muted">
              Completed
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>
          {grouped.completed.map((activity) => (
            <TimelineRow key={activity.id} activity={activity} {...sectionProps} />
          ))}
        </>
      ) : null}
    </div>
  );
}

type TimelineRowProps = {
  activity: TimelineActivity;
  now: Date;
  pendingId: string | null;
  toggle: (activity: TimelineActivity) => Promise<void>;
  setDialogId: (id: string | null) => void;
  dialogId: string | null;
  onChange: () => void;
  onTimerUpdate: (id: string, actualMinutes: number, status?: string) => void;
  startStudying: (activity: TimelineActivity) => Promise<boolean>;
  timerKey: Record<string, number>;
};

function TimelineRow({
  activity,
  now,
  pendingId,
  toggle,
  setDialogId,
  dialogId,
  onChange,
  onTimerUpdate,
  startStudying,
  timerKey,
}: TimelineRowProps) {
  const status = getReminderStatus(activity, now);
  const done = status.card === "COMPLETED";
  const current = status.card === "DUE_NOW";
  const scheduled = new Date(activity.scheduledFor);
  const running = Boolean(activity.timerRunning);
  // A reminder that is due and not yet being timed is the one moment where an
  // explicit "Start studying" is worth offering; once the timer runs, the
  // clock in the row is the action.
  const canStart = !done && !running && status.card === "DUE_NOW";
  const starting = pendingId === activity.id;

  async function handleStart() {
    const started = await startStudying(activity);
    if (started) announceDataChanged();
  }

  return (
    <div
      data-testid={`activity-row-${activity.id}`}
      data-reminder-state={status.reminderDue ? "due" : status.card.toLowerCase()}
      className={cn(
        "relative border-b border-line/50 py-2.5 pl-8 transition-colors last:border-0",
        current ? "border-brand-ring bg-brand-soft/50" : "",
        done ? "opacity-60" : "",
      )}
    >
      <div className="absolute top-2.5 bottom-2.5 left-0 w-[2px] rounded-full bg-brand-soft">
        {current ? (
          <div className="absolute -top-1 -right-0.5 h-3 w-3 rounded-full border-2 border-surface bg-brand" />
        ) : done ? (
          <div className="absolute -top-1 -right-0.5 h-3 w-3 rounded-full border-2 border-surface bg-emerald" />
        ) : null}
      </div>

      <div
        onClick={() => toggle(activity)}
        className={cn(
          "flex items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors cursor-pointer",
          done ? "bg-emerald-soft/50" : "bg-surface hover:bg-surface-muted",
        )}
      >
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            toggle(activity);
          }}
          disabled={pendingId === activity.id}
          aria-label={done ? "Mark as not done" : "Mark as done"}
          className={cn(
            "mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors",
            done
              ? "border-emerald bg-emerald text-white"
              : current
                ? "border-brand bg-brand text-white"
                : "border-line-strong bg-surface",
          )}
        >
          {pendingId === activity.id ? (
            <Loader2 size={10} className="animate-spin text-muted" />
          ) : done ? (
            <Check size={11} strokeWidth={3} />
          ) : current ? (
            <span className="h-4 w-4 rounded-full border-2 border-brand bg-white" />
          ) : null}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "block text-[12.5px] leading-snug font-medium",
                done ? "text-muted line-through" : "text-ink",
              )}
            >
              {activity.title}
            </span>
            {status.reminderDue && !done ? (
              <span className="rounded border border-brand bg-brand px-1.5 py-0.5 text-[9.5px] font-semibold text-white">
                Due now
              </span>
            ) : null}
            {canStart ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  void handleStart();
                }}
                disabled={starting}
                title="Start this session with the study timer"
                aria-label={`Start studying: ${activity.title}`}
                data-testid={`start-studying-${activity.id}`}
                className="inline-flex items-center gap-1 rounded border border-brand-ring bg-brand-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-brand-dark transition-colors hover:bg-brand hover:text-white disabled:opacity-50"
              >
                {starting ? (
                  <Loader2 size={9} className="animate-spin" />
                ) : (
                  <Play size={9} />
                )}
                Start studying
              </button>
            ) : null}
          </div>

          {/* Planned / studied / status, all three read from the saved row so
              the planner can never show a number the database does not hold. */}
          <div
            className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted"
            data-testid={`activity-meta-${activity.id}`}
          >
            <span className="flex items-center gap-1">
              <Clock size={9} />
              {timeLabel(scheduled)}
            </span>
            <span data-testid={`planned-${activity.id}`}>
              Planned: {activity.durationMinutes} min
            </span>
            <span
              data-testid={`studied-${activity.id}`}
              data-studied-minutes={activity.actualMinutes ?? 0}
              className={cn(
                "rounded border px-1.5 py-0.5 font-medium tabular-nums",
                (activity.actualMinutes ?? 0) > 0
                  ? "border-emerald-soft bg-emerald-soft/60 text-emerald"
                  : "border-line bg-surface-muted text-muted",
              )}
            >
              Studied: {formatStudyTime(activity.actualMinutes ?? 0)}
            </span>
            <span
              data-testid={`status-${activity.id}`}
              className="rounded border border-line px-1.5 py-0.5 font-medium text-ink-soft"
            >
              Status: {done ? "Completed" : current ? "In progress" : "Not started"}
            </span>
            {activity.reminderEnabled ? (
              <span className="flex items-center gap-1">
                <Bell size={9} className="text-brand" />
                {activity.reminderAt
                  ? formatDateTime(new Date(activity.reminderAt))
                  : "no time set"}
              </span>
            ) : null}
            <ReminderBadge status={status} />
            {status.minutesLate > 0 && !done ? (
              <span className="text-brand-dark">
                {status.minutesLate} min late
              </span>
            ) : null}
          </div>

          {activity.courseCode ? (
            <span className="font-mono text-[10px]">{activity.courseCode}</span>
          ) : null}
        </div>

        <span onClick={(event) => event.stopPropagation()}>
          <StudyTimer
            key={`${activity.id}-${timerKey[activity.id] ?? 0}`}
            activityId={activity.id}
            actualMinutes={activity.actualMinutes ?? 0}
            timerRunning={activity.timerRunning ?? false}
            startedAt={activity.startedAt ?? null}
            onUpdate={(actualMinutes, status) =>
              onTimerUpdate(activity.id, actualMinutes, status)
            }
            className="ml-2"
          />
        </span>

        <span onClick={(event) => event.stopPropagation()}>
          <ReminderButton
            activity={activity}
            open={dialogId === activity.id}
            setOpen={(open) => setDialogId(open ? activity.id : null)}
            onChange={onChange}
            onStartStudying={() => startStudying(activity)}
          />
        </span>
      </div>
    </div>
  );
}
