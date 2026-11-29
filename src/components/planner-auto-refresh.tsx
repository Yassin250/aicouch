"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock } from "lucide-react";

import { ReminderNotifier, REMINDER_EVENT } from "@/components/reminder-notifier";

/** Fired whenever the client has written to a study endpoint and the server
 *  data on screen is now known to be out of date. */
export const DATA_CHANGED_EVENT = "study-coach:data-changed";

/** Tell every open screen that the study data it renders is stale. */
export function announceDataChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT));
}

const POLL_INTERVAL_MS = 15_000;
const MIN_GAP_MS = 1_500;

type FallbackReminder = { id: string; title: string };

/**
 * Subscribes the current page to server data changes and re-runs its server
 * components when they happen.
 *
 * Three things must be true for the dashboard to update itself:
 *  1. the server components are re-fetched      → `router.refresh()`
 *  2. the client Router Cache is bypassed       → refresh requests are
 *     cancelled first, because a plain refresh can replay a cached payload for
 *     a dynamic route and the screen then looks frozen.
 *  3. something knows the data changed          → the notifier fires an event
 *     the moment a reminder is shown, study mutations fire another, and a
 *     timer covers everything else (another tab, the server scheduler, a
 *     reminder falling due).
 */
export function useAutoRefresh() {
  const router = useRouter();
  const lastRun = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;

    function run() {
      if (!active || document.visibilityState === "hidden") return;

      const now = Date.now();
      if (now - lastRun.current < MIN_GAP_MS) return;
      lastRun.current = now;

      // Escape hatch from the Router Cache. Guarded because it is not part of
      // every Next.js release; the interval still covers older versions.
      try {
        (router as unknown as { cancelPendingRefresh?: () => void })
          .cancelPendingRefresh?.();
      } catch {
        // Ignore: no such helper in this version.
      }

      router.refresh();
    }

    function schedule() {
      if (pending.current) return;
      // Coalesce several change events from one action into one refresh.
      pending.current = setTimeout(() => {
        pending.current = null;
        run();
      }, 250);
    }

    const interval = setInterval(run, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };

    window.addEventListener(REMINDER_EVENT, schedule);
    window.addEventListener(DATA_CHANGED_EVENT, schedule);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      active = false;
      clearInterval(interval);
      if (pending.current) clearTimeout(pending.current);
      window.removeEventListener(REMINDER_EVENT, schedule);
      window.removeEventListener(DATA_CHANGED_EVENT, schedule);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);
}


/**
 * Keeps server-rendered pages current without a manual reload, and shows an
 * in-page toast when the browser cannot raise a system notification.
 *
 * Three things must be true for the dashboard to update itself:
 *  1. the server components are re-fetched      → `router.refresh()`
 *  2. the client Router Cache is bypassed       → refresh requests are
 *     cancelled first, because a plain refresh can replay a cached payload for
 *     a dynamic route and the screen then looks frozen.
 *  3. something knows the data changed          → the notifier fires an event
 *     the moment a reminder is shown, study mutations fire another, and a
 *     timer covers everything else (another tab, the server scheduler, a
 *     reminder falling due).
 *
 * It also mounts ReminderNotifier, so any signed-in page both stays fresh and
 * can deliver reminders.
 */
export function PlannerAutoRefresh({
  withNotifier = true,
}: {
  withNotifier?: boolean;
}) {
  useAutoRefresh();
  const [fallback, setFallback] = useState<FallbackReminder[] | null>(null);

  useEffect(() => {
    function onReminder(event: Event) {
      const detail = (event as CustomEvent<{ fallback?: FallbackReminder[] }>)
        .detail;
      setFallback(detail?.fallback?.length ? detail.fallback : null);
    }
    window.addEventListener(REMINDER_EVENT, onReminder);
    return () => window.removeEventListener(REMINDER_EVENT, onReminder);
  }, []);

  return (
    <>
      {withNotifier ? <ReminderNotifier /> : null}
      {fallback ? (
        <div
          role="status"
          aria-live="polite"
          className="animate-rise fixed right-4 bottom-4 z-50 w-[min(340px,calc(100vw-2rem))] rounded-xl border border-brand-ring bg-surface p-3.5 shadow-[0_10px_30px_rgba(35,83,71,0.18)]"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <CalendarClock size={14} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-ink">
                {fallback.length === 1
                  ? "Your study session is due now"
                  : `${fallback.length} study sessions are due now`}
              </p>
              <ul className="mt-1 space-y-0.5">
                {fallback.slice(0, 3).map((reminder) => (
                  <li
                    key={reminder.id}
                    className="truncate text-[12px] text-ink-soft"
                  >
                    {reminder.title}
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-[11px] leading-snug text-muted">
                Allow notifications for this site to also get system alerts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFallback(null)}
              className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted hover:bg-surface-muted"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
