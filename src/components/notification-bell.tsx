"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing, CheckCheck, Loader2, Play } from "lucide-react";

import { cn } from "@/lib/utils";
import { announceDataChanged } from "@/components/planner-auto-refresh";

/** How often the bell checks for newly due reminders while the tab is open. */
const POLL_INTERVAL_MS = 15_000;

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  href: string | null;
  activityId: string | null;
  readAt: string | null;
  createdAt: string;
};

type Payload = { unread: number; items: NotificationItem[] };

/** "now", "3 min ago", "14:30", "27 Nov". */
function relativeTime(iso: string, nowMs: number): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diff = nowMs - then;
  if (diff < 60_000) return "now";
  if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)} min ago`;
  const date = new Date(then);
  const today = new Date(nowMs).toDateString() === date.toDateString();
  const pad = (n: number) => String(n).padStart(2, "0");
  return today
    ? `${pad(date.getHours())}:${pad(date.getMinutes())}`
    : `${date.getDate()} ${date.toLocaleString("en", { month: "short" })}`;
}

/**
 * The notification bell in the top bar.
 *
 * Polling, not a second transport: the app already keeps the signed-in screen
 * fresh with a 15-second refresh loop (`useAutoRefresh`) and the reminder
 * notifier already polls `/api/notifications` on the same cadence. The bell
 * polls its own endpoint on that same interval, and the GET raises anything
 * newly due before it reads, so the list and the badge are always the same
 * server state.
 *
 * It deliberately does not touch the service worker or the browser
 * notification path: those keep delivering exactly as before, and both write
 * through the same de-duplicating insert.
 */
export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Payload>({ unread: 0, items: [] });
  const [loaded, setLoaded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  /** The highest unread count this tab has already seen, so a new arrival can
   *  be noticed without comparing whole lists. */
  const seenUnread = useRef(0);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/notification-centre", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const payload = (await response.json()) as Payload;
      setData(payload);
      setLoaded(true);

      // A new notification arrived: the reminder flags on the server may have
      // changed with it (reminderNotified), so let the open screens re-read.
      if (payload.unread > seenUnread.current) {
        announceDataChanged();
      }
      seenUnread.current = payload.unread;
    } catch {
      // Offline or the server is restarting: keep showing the last list.
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function tick() {
      if (!active || document.visibilityState === "hidden") return;
      await load();
    }

    void tick();
    const interval = setInterval(tick, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVisible);

    // A reminder the browser notification path just showed is already in the
    // list on the server; re-read rather than waiting for the next tick.
    const onDataChanged = () => void tick();
    window.addEventListener("study-coach:reminder-delivered", onDataChanged);

    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("study-coach:reminder-delivered", onDataChanged);
    };
  }, [load]);

  // Relative timestamps stay honest while the panel is open.
  useEffect(() => {
    if (!open) return;
    const interval = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, [open]);

  async function post(body: { id: string } | { all: true }) {
    const response = await fetch("/api/notification-centre", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as Payload;
    setData(payload);
    seenUnread.current = payload.unread;
    return payload;
  }

  async function markRead(id: string) {
    setBusyId(id);
    try {
      await post({ id });
    } finally {
      setBusyId(null);
    }
  }

  async function markAll() {
    setMarkingAll(true);
    try {
      await post({ all: true });
    } finally {
      setMarkingAll(false);
    }
  }

  /**
   * Open the notification's session.
   *
   * A study reminder points at the planner with `?start=<activityId>`, which
   * `PlannerStartAction` turns into the session's **existing** timer. This
   * component starts nothing itself: it marks the notification read and
   * navigates, so there is still exactly one timer and one study record.
   */
  async function openItem(item: NotificationItem) {
    if (!item.readAt) void markRead(item.id);
    setOpen(false);

    if (item.href) {
      router.push(item.href);
      return;
    }
    if (item.activityId) {
      router.push(`/planner?start=${encodeURIComponent(item.activityId)}`);
    }
  }

  const unread = data.unread;
  const badge = unread > 9 ? "9+" : String(unread);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value);
          if (!open) {
            setNowMs(Date.now());
            void load();
          }
        }}
        aria-label={
          unread > 0
            ? `Notifications, ${unread} unread`
            : "Notifications"
        }
        aria-expanded={open}
        data-testid="notification-bell"
        data-unread={unread}
        className="relative flex items-center rounded-lg border border-line bg-surface p-2 text-ink-soft transition-colors hover:bg-surface-muted"
      >
        {unread > 0 ? (
          <BellRing size={16} strokeWidth={2} className="text-brand-dark" />
        ) : (
          <Bell size={16} strokeWidth={2} />
        )}
        {unread > 0 ? (
          <span
            data-testid="notification-badge"
            className="absolute -top-1.5 -right-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-rose px-1 text-[10px] font-bold text-white ring-2 ring-surface"
          >
            {badge}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div
            data-testid="notification-panel"
            className="animate-rise absolute right-0 z-20 mt-2 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line bg-surface shadow-lg shadow-ink/5"
          >
            <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
              <div className="text-[13px] font-semibold text-ink">
                Notifications
                {unread > 0 ? (
                  <span className="ml-1.5 chip border-brand-ring bg-brand-soft text-[9.5px] text-brand-dark">
                    {unread} new
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={markAll}
                disabled={markingAll || unread === 0}
                data-testid="notification-mark-all"
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] font-medium text-brand-dark transition-colors hover:bg-brand-soft disabled:opacity-40"
              >
                {markingAll ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <CheckCheck size={12} />
                )}
                Mark all read
              </button>
            </div>

            {!loaded ? (
              <div className="flex items-center justify-center px-4 py-8 text-muted">
                <Loader2 size={16} className="animate-spin" />
              </div>
            ) : data.items.length === 0 ? (
              <div
                data-testid="notification-empty"
                className="px-4 py-9 text-center"
              >
                <span className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-muted">
                  <Bell size={16} />
                </span>
                <p className="text-[12.5px] font-medium text-ink-soft">
                  No notifications yet
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-muted">
                  You will be told here when a study reminder falls due.
                </p>
              </div>
            ) : (
              <ul
                data-testid="notification-list"
                className="max-h-[min(420px,60vh)] overflow-y-auto"
              >
                {data.items.map((item) => {
                  const isUnread = !item.readAt;
                  return (
                    <li
                      key={item.id}
                      data-testid={`notification-item-${item.id}`}
                      data-read={isUnread ? "false" : "true"}
                      className={cn(
                        "border-b border-line/60 last:border-0",
                        isUnread ? "bg-brand-soft/40" : "bg-surface",
                      )}
                    >
                      <div className="flex items-start gap-2.5 px-3.5 py-2.5">
                        <span
                          className={cn(
                            "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                            isUnread ? "bg-rose" : "bg-transparent",
                          )}
                        />
                        <button
                          type="button"
                          onClick={() => void openItem(item)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span
                              className={cn(
                                "truncate text-[12.5px]",
                                isUnread
                                  ? "font-semibold text-ink"
                                  : "font-medium text-ink-soft",
                              )}
                            >
                              {item.title}
                            </span>
                            <span className="shrink-0 text-[10.5px] text-muted">
                              {relativeTime(item.createdAt, nowMs)}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-muted">
                            {item.body}
                          </p>
                          {item.activityId ? (
                            <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-dark">
                              <Play size={10} />
                              Start studying
                            </span>
                          ) : null}
                        </button>

                        {isUnread ? (
                          <button
                            type="button"
                            onClick={() => void markRead(item.id)}
                            disabled={busyId === item.id}
                            aria-label="Mark as read"
                            title="Mark as read"
                            data-testid={`notification-read-${item.id}`}
                            className="shrink-0 rounded-md p-1 text-muted transition-colors hover:bg-surface-muted hover:text-brand-dark disabled:opacity-40"
                          >
                            {busyId === item.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <CheckCheck size={12} />
                            )}
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
