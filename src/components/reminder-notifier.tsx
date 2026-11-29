"use client";

import { useEffect } from "react";

/** Broadcast after a reminder is shown, so open screens can refresh instead of
 *  waiting for their next poll. */
export const REMINDER_EVENT = "study-coach:reminder-delivered";

const STORAGE_ENDPOINT_KEY = "study-coach:device-endpoint";
const POLL_INTERVAL_MS = 15_000;

/** Give up on a browser that has not granted permission after this long, so a
 *  reminder set today does not pop a notification prompt a week from now. */
const PERMISSION_WINDOW_MS = 10 * 60_000;

/** `pushManager.getSubscription()` may never settle; never let it block a tick. */
const PUSH_LOOKUP_TIMEOUT_MS = 2_000;

type PendingReminder = {
  id: string;
  title: string;
  reminderAt: string | null;
  /** Planned study duration, shown on the banner. */
  durationMinutes?: number;
};

type NotificationsPayload = {
  pending?: PendingReminder[];
};

function readDeviceKey(): string | null {
  try {
    const existing = window.localStorage.getItem(STORAGE_ENDPOINT_KEY);
    if (existing) return existing;
    const created = `tab:${crypto.randomUUID()}`;
    window.localStorage.setItem(STORAGE_ENDPOINT_KEY, created);
    return created;
  } catch {
    // Private mode or storage disabled: no per-device record, still notify.
    return null;
  }
}

/**
 * Shows study reminders in the browser and tells open screens to refresh.
 *
 * Why the service worker and not `new Notification(...)`: Chrome throws
 * "Illegal constructor" for page-level notifications, so the old code silently
 * produced nothing. Registration `showNotification` is the one API that works
 * on desktop and on Android, so it is used for both push and in-tab delivery.
 *
 * Delivery is once per device: the server keeps a reminder_delivery row per
 * activity and device endpoint, and this component only acknowledges after the
 * browser has accepted the notification.
 *
 * Each effect run owns its own poll loop and tears it down on cleanup. There is
 * deliberately no "already started" ref guard: React Strict Mode mounts, tears
 * down and remounts effects in development, and a guard would keep the torn-down
 * instance marked as started while its loop was already dead — reminders would
 * then never be delivered. Exactly-once delivery is enforced server-side, so a
 * second loop can never double-notify.
 */
export function ReminderNotifier() {
  useEffect(() => {
    let active = true;
    let interval: ReturnType<typeof setInterval> | null = null;
    let registration: ServiceWorkerRegistration | null = null;
    const deviceKey = readDeviceKey();
    const allowedSince = Date.now();
    /** Reminder ids this tab has already shown. The server is authoritative, but
     *  a tick that overlaps the acknowledge round-trip can still receive the same
     *  reminder in `pending`; this keeps it from being displayed twice. */
    const shownHere = new Set<string>();

    /** Prefer the push endpoint as this device's identity so Web Push and the
     *  in-tab notifier share one "already shown here" record.
     *
     *  `getSubscription()` can hang indefinitely in Chromium (it waits on the
     *  push service, which may be unreachable), and a hung promise here would
     *  stall the whole poll loop and silently disable reminders. Racing it
     *  against a timeout keeps the loop alive and falls back to the local key. */
    async function resolveDeviceId(): Promise<string | null> {
      if (!registration?.pushManager) return deviceKey;

      try {
        const subscription = await Promise.race([
          registration.pushManager.getSubscription(),
          new Promise<null>((resolve) =>
            setTimeout(() => resolve(null), PUSH_LOOKUP_TIMEOUT_MS),
          ),
        ]);
        if (subscription?.endpoint) return `push:${subscription.endpoint}`;
      } catch {
        // Push unsupported here; fall back to the local key.
      }
      return deviceKey;
    }

    async function show(reminder: PendingReminder, id: string) {
      if (!registration) return false;
      if (shownHere.has(reminder.id)) return true;
      // Mark before awaiting, so two concurrent ticks cannot both display it.
      shownHere.add(reminder.id);

      try {
        // `renotify` and `timestamp` are part of the Notification spec but are
        // missing from the bundled DOM typings, so widen the options type.
        const options: NotificationOptions & {
          renotify?: boolean;
          timestamp?: number;
          // Notification actions are in the spec but not in these typings.
          actions?: { action: string; title: string }[];
        } = {
          // The planned duration is what the student set when they planned the
          // session; it is shown, never recorded as time studied.
          body: reminder.durationMinutes
            ? `${reminder.title} · ${reminder.durationMinutes} min planned`
            : reminder.title,
          icon: "/icon.svg",
          badge: "/icon.svg",
          tag: `study-reminder-${reminder.id}`,
          // Same tag replaces an existing notification instead of stacking.
          renotify: false,
          timestamp: Date.now(),
          // `activityId` lets the service worker and the click handler below
          // offer "start studying" for this exact session, using the planner's
          // own timer.
          data: { url: "/planner", activityId: reminder.id },
          actions: [{ action: "start", title: "Start studying" }],
        };
        await registration.showNotification("Study reminder", options);
      } catch (error) {
        console.error("[ReminderNotifier] showNotification failed", error);
        // Let the next tick retry this one.
        shownHere.delete(reminder.id);
        return false;
      }

      // Acknowledge only after the browser accepted it, so a failed render is
      // retried on the next tick instead of being lost.
      try {
        await fetch("/api/notifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ activityId: reminder.id, endpoint: id }),
        });
      } catch {
        // Server is authoritative; a lost ack is retried next tick.
      }

      window.dispatchEvent(new CustomEvent(REMINDER_EVENT));
      return true;
    }

    async function tick() {
      if (!active || document.visibilityState === "hidden") return;

      // A toast still tells the student the session is due when the browser
      // cannot show a system notification.
      const canNotify = Notification.permission === "granted";
      const mayPrompt =
        Notification.permission === "default" &&
        Date.now() - allowedSince < PERMISSION_WINDOW_MS;

      try {
        const deviceId = await resolveDeviceId();
        const query = deviceId ? `?endpoint=${encodeURIComponent(deviceId)}` : "";
        const response = await fetch(`/api/notifications${query}`, {
          cache: "no-store",
        });
        if (!response.ok) return;

        const payload = (await response.json()) as NotificationsPayload;
        const pending = payload.pending ?? [];
        if (!pending.length) return;

        if (canNotify && deviceId) {
          for (const reminder of pending) {
            if (!active) return;
            const shown = await show(reminder, deviceId);
            if (!shown) break;
          }
          return;
        }

        if (mayPrompt) {
          // Ask once, on the student's own click-free moment, then re-check on
          // the next tick with whatever they answered.
          const result = await Notification.requestPermission().catch(
            () => "default" as NotificationPermission,
          );
          if (result === "granted" && deviceId) {
            for (const reminder of pending) {
              await show(reminder, deviceId);
            }
            return;
          }
        }

        window.dispatchEvent(
          new CustomEvent(REMINDER_EVENT, { detail: { fallback: pending } }),
        );
      } catch (error) {
        // Never let the notifier break the page.
        console.error("[ReminderNotifier] tick failed", error);
      }
    }

    /**
     * A notification click lands here as well as in the service worker. The
     * planner opens with `?start=<activityId>` and starts that session's
     * existing timer; when the notification had no session (an old payload)
     * this is simply a navigation to the planner.
     */
    function onNotificationClick(event: Event) {
      const detail = (event as CustomEvent<{ notification?: Notification }>)
        .detail;
      const data = (detail?.notification?.data ?? {}) as {
        activityId?: string | null;
        url?: string;
      };
      const target =
        detail?.notification && "action" in detail.notification
          ? (detail.notification as Notification & { action?: string }).action
          : undefined;
      const startFrom =
        target === "start" && data.activityId ? data.activityId : null;
      const url = startFrom
        ? `/planner?start=${encodeURIComponent(startFrom)}`
        : data.url || "/planner";
      window.location.assign(url);
    }

    async function start() {
      if (!("serviceWorker" in navigator) || !("Notification" in window)) return;

      try {
        registration = await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
      } catch (error) {
        console.error("[ReminderNotifier] service worker registration failed", error);
        return;
      }

      // The effect may have been torn down (and a fresh one mounted) while the
      // awaits above were in flight — React Strict Mode does exactly this in
      // development. Starting a poll loop bound to this dead closure would
      // silently disable reminders, so bail out and let the live instance run.
      if (!active) return;

      await tick();
      if (!active) return;
      interval = setInterval(tick, POLL_INTERVAL_MS);
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    navigator.serviceWorker?.addEventListener("notificationclick", onNotificationClick);
    void start();

    return () => {
      active = false;
      if (interval) clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener(
        "notificationclick",
        onNotificationClick,
      );
    };
  }, []);

  return null;
}
