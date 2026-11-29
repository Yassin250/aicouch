"use client";

import { useSyncExternalStore, useState } from "react";
import { Bell, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

type ReminderTestButtonProps = {
  className?: string;
};

const NOOP_SUBSCRIBE = () => () => {};

/** Reads browser capabilities without touching them during a render pass. */
function useBrowserNotificationSupport() {
  return useSyncExternalStore(
    NOOP_SUBSCRIBE,
    () => (typeof window !== "undefined" && "Notification" in window ? "yes" : "no"),
    () => "no",
  );
}

/**
 * "Can this browser show me a reminder?" — checked in the right order, and
 * reporting what actually happened rather than assuming success.
 *
 * The system notification is raised through the service worker registration.
 * `new Notification(...)` is not used: Chrome throws "Illegal constructor" for
 * it, which is why the previous version of this button could report success
 * while nothing appeared on screen.
 */
export function ReminderTestButton({ className }: ReminderTestButtonProps) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );
  const supported = useBrowserNotificationSupport() === "yes";
  const [permissionOverride, setPermissionOverride] =
    useState<NotificationPermission | null>(null);
  // Permission can change (the request below, or the browser's own settings),
  // so prefer the fresh value when we have one.
  const permission: NotificationPermission = supported
    ? (permissionOverride ?? Notification.permission)
    : "denied";

  function permissionLabel(value: NotificationPermission) {
    if (value === "granted") return "allowed";
    if (value === "denied") return "blocked in browser settings";
    return "not requested yet";
  }

  async function runTest() {
    setBusy(true);
    setResult(null);

    try {
      if (!supported) {
        setResult({
          ok: false,
          message: "This browser does not support notifications.",
        });
        return;
      }

      if (Notification.permission === "denied") {
        setResult({
          ok: false,
          message:
            "Notifications are blocked for this site. Unblock them in the browser's site settings, then try again.",
        });
        return;
      }

      if (Notification.permission === "default") {
        const answer = await Notification.requestPermission().catch(
          () => "default" as NotificationPermission,
        );
        setPermissionOverride(answer);
        if (answer !== "granted") {
          setResult({
            ok: false,
            message:
              answer === "denied"
                ? "Notifications were blocked. Reminders will appear as an in-page alert instead."
                : "Notification permission was not granted.",
          });
          return;
        }
      }

      // 1. System notification through the service worker.
      let showedSystemNotification = false;
      let systemError: string | null = null;
      try {
        const registration = await navigator.serviceWorker.ready;
        await registration.showNotification("Test reminder", {
          body: "Study reminders will appear like this.",
          icon: "/icon.svg",
          tag: "study-reminder-test",
          data: { url: "/planner" },
        });
        showedSystemNotification = true;
      } catch (error) {
        systemError = error instanceof Error ? error.message : String(error);
      }

      // 2. Web Push to every registered subscription (proves tab-closed path).
      const response = await fetch("/api/push/test-notification", {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));

      if (!showedSystemNotification) {
        setResult({
          ok: false,
          message: `The browser refused to display the notification (${systemError ?? "unknown error"}). Check that notifications are allowed for this site and that Focus/Do Not Disturb is off.`,
        });
        return;
      }

      if (!response.ok || !data.ok) {
        setResult({
          ok: false,
          message: `On-screen notification shown. Push to a closed browser failed: ${data.error ?? `HTTP ${response.status}`}`,
        });
        return;
      }

      setResult({
        ok: true,
        message: `On-screen notification shown and accepted by ${data.sent} of ${data.subscriptionCount} push subscription(s). If no banner appeared, check the operating system's notification settings for this browser.`,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <button
        type="button"
        onClick={runTest}
        disabled={busy}
        className={cn(
          "flex items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1.5 text-[11.5px] font-medium text-ink-soft transition-colors hover:bg-surface-muted disabled:opacity-40",
        )}
        title="Check that this browser can show study reminders"
      >
        {busy ? (
          <Loader2 size={12} className="animate-spin" />
        ) : (
          <Bell size={12} />
        )}
        Test notifications
      </button>
      <span
        aria-live="polite"
        className={cn(
          "text-[11px] leading-relaxed",
          result ? (result.ok ? "text-emerald" : "text-rose") : "text-muted",
        )}
      >
        {result
          ? result.message
          : supported
            ? `Notifications: ${permissionLabel(permission)}`
            : "Notifications unsupported"}
      </span>
    </div>
  );
}
