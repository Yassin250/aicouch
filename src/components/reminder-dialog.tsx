"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellOff,
  Loader2,
  Play,
  X,
} from "lucide-react";

import { cn } from "@/lib/utils";

type ReminderActivity = {
  id: string;
  title: string;
  status: string;
  reminderEnabled: boolean;
  reminderAt: string | null;
  reminderNotified: boolean;
  /** Planned study duration for this session, in minutes. */
  durationMinutes?: number;
  /** True while the existing study timer is running on this session. */
  timerRunning?: boolean;
};

/** Lengths the planner already offers, plus whatever the session was planned for. */
const DURATION_OPTIONS = [15, 25, 30, 45, 60, 90, 120];

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function toDateTimeLocal(date: Date) {
  return `${pad2(date.getFullYear())}-${pad2(date.getMonth() + 1)}-${pad2(
    date.getDate(),
  )}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function fromDateTimeLocal(value: string) {
  return new Date(value);
}

type ReminderDialogProps = {
  activity: ReminderActivity;
  open: boolean;
  onClose: () => void;
  onChange: () => void;
  /** Start studying now, using the planner's existing timer. */
  onStartStudying?: () => Promise<boolean>;
};

export function ReminderDialog({
  activity,
  open,
  onClose,
  onChange,
  onStartStudying,
}: ReminderDialogProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(activity.reminderEnabled);
  const [reminderAt, setReminderAt] = useState(
    activity.reminderAt ? toDateTimeLocal(new Date(activity.reminderAt)) : "",
  );
  const [minutes, setMinutes] = useState(
    String(activity.durationMinutes ?? 60),
  );
  const [starting, setStarting] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const supported = typeof window !== "undefined" && "Notification" in window;
  const [permission, setPermission] = useState<NotificationPermission>(
    supported ? Notification.permission : "default",
  );

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open) return null;

  const dialog = (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div
        className="animate-fade absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
        onClick={() => (busy ? null : onClose)}
      />

      <form
        className="animate-rise relative z-10 w-full max-w-[520px] overflow-hidden rounded-t-2xl border border-line bg-surface shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">
              Study reminder
            </h2>
            <p className="mt-0.5 text-[12px] text-muted">
              {activity.title}
            </p>
          </div>
          <button
            type="button"
            onClick={() => (busy || success ? null : onClose)}
            disabled={busy || success !== null}
            className="rounded-md p-1.5 text-muted hover:bg-surface-muted disabled:opacity-40"
          >
            <X size={17} />
          </button>
        </div>

        {success ? (
          <div className="px-5 py-8 text-center">
            <div className="flex items-center justify-center gap-2 mb-3">
              <Bell size={20} className="text-brand" />
              <span className="text-[13px] font-medium text-ink">{success}</span>
            </div>
            <p className="text-[12px] text-muted mb-6">
              Closing automatically…
            </p>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost"
            >
              Close
            </button>
          </div>
        ) : (
          <>
            <div className="space-y-3.5 px-5 py-4">
              {!supported ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-soft bg-amber-soft px-3.5 py-2.5 text-[12.5px] text-amber">
                  <BellOff size={15} className="mt-0.5 shrink-0" />
                  <span>
                    Notifications are not supported in this browser.
                  </span>
                </div>
              ) : permission === "denied" ? (
                <div className="flex items-start gap-2 rounded-xl border border-rose-soft bg-rose-soft px-3.5 py-2.5 text-[12.5px] text-rose">
                  <BellOff size={15} className="mt-0.5 shrink-0" />
                  <span>
                    Notifications are blocked for this site. Unblock them in your
                    browser settings to use reminders.
                  </span>
                </div>
              ) : null}

              <div className="flex items-center gap-2">
                <input
                  id="reminder-enable"
                  type="checkbox"
                  checked={enabled}
                  onChange={() => setEnabled((prev) => !prev)}
                  disabled={busy || !supported}
                  className="rounded border-line-strong bg-surface text-brand focus:border-brand"
                />
                <label
                  htmlFor="reminder-enable"
                  className={cn(
                    "text-[13px] font-medium transition-colors",
                    enabled ? "text-ink" : "text-muted",
                  )}
                >
                  Remind me about this session
                </label>
                {!supported ? (
                  <span className="text-[11px] text-muted">Not supported</span>
                ) : permission === "default" ? (
                  <span className="text-[11px] text-muted">
                    You will be asked to allow notifications
                  </span>
                ) : null}
              </div>

              {enabled && supported ? (
                <>
                  <div>
                    <label className="label" htmlFor="reminder-at">
                      Reminder date &amp; time
                    </label>
                    <input
                      id="reminder-at"
                      type="datetime-local"
                      value={reminderAt}
                      onChange={(event) => setReminderAt(event.target.value)}
                      min={toDateTimeLocal(new Date())}
                      className="field"
                      disabled={busy}
                      required
                    />
                    <p className="mt-0.5 text-[11px] text-muted">
                      You will be notified when the time arrives.
                    </p>
                  </div>

                  {/* The planned length of the session. It travels with the
                      reminder and is what "Start studying" sets up; the time
                      actually studied is still measured by the timer. */}
                  <div>
                    <label className="label" htmlFor="reminder-minutes">
                      Planned study duration
                    </label>
                    <select
                      id="reminder-minutes"
                      value={minutes}
                      onChange={(event) => setMinutes(event.target.value)}
                      className="field"
                      disabled={busy}
                    >
                      {[...new Set([...DURATION_OPTIONS, Number(minutes)])]
                        .sort((a, b) => a - b)
                        .map((value) => (
                          <option key={value} value={value}>
                            {value} minutes
                          </option>
                        ))}
                    </select>
                    <p className="mt-0.5 text-[11px] text-muted">
                      When this reminder is due you can start this session
                      straight from it.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      id="reminder-push"
                      type="checkbox"
                      checked={pushEnabled}
                      onChange={(event) => togglePush(event.target.checked)}
                      disabled={busy || permission !== "granted"}
                      className="rounded border-line-strong bg-surface text-brand focus:border-brand"
                    />
                    <label htmlFor="reminder-push" className="text-[13px] font-medium text-ink">
                      Notify even when the browser is closed
                    </label>
                    {permission !== "granted" ? (
                      <span className="text-[11px] text-muted">
                        Requires notification permission
                      </span>
                    ) : null}
                  </div>
                </>
              ) : null}

              {error ? (
                <div className="flex items-start gap-2 rounded-xl border border-rose-soft bg-rose-soft px-3.5 py-2.5 text-[12.5px] text-rose">
                  <X size={15} className="mt-0.5 shrink-0" />
                  {error}
                </div>
              ) : null}

              {/* One reminder, one timer: this starts the session's existing
                  timer, it does not open a second one. */}
              {onStartStudying ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-muted px-3.5 py-2.5">
                  <span className="min-w-0 flex-1 text-[12px] text-ink-soft">
                    {activity.timerRunning
                      ? "This session's timer is already running."
                      : `Start this session now — it is planned for ${minutes} minutes.`}
                  </span>
                  <button
                    type="button"
                    onClick={handleStartStudying}
                    disabled={busy || starting}
                    className="btn btn-subtle px-2.5 py-1 text-[12px]"
                    data-testid={`reminder-start-${activity.id}`}
                  >
                    {starting ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Play size={13} />
                    )}
                    {activity.timerRunning ? "Open timer" : "Start studying"}
                  </button>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between border-t border-line bg-surface-muted px-5 py-3">
              <button
                type="button"
                onClick={() => (busy ? null : onClose)}
                disabled={busy}
                className="btn btn-ghost"
              >
                Close
              </button>

              {enabled ? (
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={busy}
                  className="btn btn-ghost text-rose hover:bg-rose-soft hover:text-rose"
                >
                  Cancel reminder
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleSave}
                disabled={busy || (enabled && !reminderAt)}
                className="btn btn-primary"
              >
                {busy ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Saving…
                  </>
                ) : (
                  <>
                    <Bell size={14} />
                    {enabled ? "Set reminder" : "Save"}
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );

  async function requestPermission() {
    if (!supported || Notification.permission !== "default") return;
    try {
      setPermission(await Notification.requestPermission());
    } catch {
      // Request failed; the reminder still saves, it just cannot notify.
    }
  }

  /**
   * Start the session's existing timer, then close so the student lands on the
   * running clock. The planned duration is saved first when it was changed, so
   * the session keeps the length the student chose in this dialog.
   */
  async function handleStartStudying() {
    if (!onStartStudying) return;
    setStarting(true);
    setError(null);

    try {
      const planned = Number(minutes);
      if (
        Number.isFinite(planned) &&
        planned > 0 &&
        planned !== activity.durationMinutes
      ) {
        const saved = await savePlannedDuration(planned);
        if (!saved) {
          setStarting(false);
          return;
        }
      }

      const started = await onStartStudying();
      if (!started) {
        setError("The timer could not be started. Try again.");
        setStarting(false);
        return;
      }

      onChange();
      onClose();
    } catch {
      setError("Could not reach the server. Check your connection.");
      setStarting(false);
    }
  }

  /** Persist the planned duration on the session. Returns false on failure. */
  async function savePlannedDuration(minutesValue: number): Promise<boolean> {
    try {
      const response = await fetch(`/api/activities/${activity.id}/reminder`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ durationMinutes: minutesValue }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error ?? "The planned duration could not be saved.");
        return false;
      }
      return true;
    } catch {
      setError("Could not reach the server. Check your connection.");
      return false;
    }
  }

  async function handleSave() {
    setBusy(true);
    setError(null);

    try {
      if (!enabled) {
        await fetch(`/api/activities/${activity.id}/reminder`, {
          method: "DELETE",
        });
        setPushEnabled(false);
        onChange();
        onClose();
        return;
      }

      const due = fromDateTimeLocal(reminderAt);
      const existing = activity.reminderAt
        ? new Date(activity.reminderAt)
        : null;

      let response: Response;
      if (existing && !Number.isNaN(existing.getTime())) {
        response = await fetch(`/api/activities/${activity.id}/reminder`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            enabled: true,
            reminderAt: due.toISOString(),
            durationMinutes: Number(minutes),
          }),
        });
      } else {
        response = await fetch(`/api/activities/${activity.id}/reminder`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            enabled: true,
            reminderAt: due.toISOString(),
            durationMinutes: Number(minutes),
          }),
        });
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "The reminder could not be saved.");
        setBusy(false);
        return;
      }

      // Saving a reminder is the gesture that grants notifications, so ask
      // here (always inside a click) rather than from a background poll, which
      // browsers are allowed to ignore.
      await requestPermission();

      const canNotify =
        supported &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted";

      // "Notify even when the browser is closed" is a push subscription. Do it
      // whenever permission allows, not only when the box happens to be
      // ticked: a reminder the student set should reach them with the tab shut.
      if (canNotify) {
        const subscribed = await subscribePush();
        setPushEnabled(subscribed);
      }

      setSuccess(
        canNotify
          ? "Reminder saved"
          : "Reminder saved — enable notifications to be alerted",
      );
      onChange();
      // The planned duration is saved with the reminder, and the planner's
      // "Planned" figure is rendered by a server component: re-read it so the
      // number on screen is the one the database holds.
      router.refresh();
      setTimeout(() => onClose(), 1500);
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    setError(null);

    try {
      const response = await fetch(`/api/activities/${activity.id}/reminder`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error ?? "The reminder could not be cancelled.");
        setBusy(false);
        return;
      }
      setEnabled(false);
      setPushEnabled(false);
      setSuccess("Reminder cancelled");
      onChange();
      setTimeout(() => onClose(), 1500);
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function subscribePush(): Promise<boolean> {
    try {
      const registration = await navigator.serviceWorker.ready;
      const keyResponse = await fetch("/api/push/vapid-public-key", {
        cache: "no-store",
      });
      if (!keyResponse.ok) return false;
      const { publicKey } = await keyResponse.json();
      if (!publicKey) return false;

      const existing = await registration.pushManager.getSubscription();
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));

      const getKey = (key: "p256dh" | "auth") => {
        const k = subscription.getKey(key);
        return k ? arrayBufferToBase64(k) : "";
      };

      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          p256dh: getKey("p256dh"),
          auth: getKey("auth"),
        }),
      });

      return response.ok;
    } catch {
      // Push unsupported or blocked: reminders still arrive while a tab is open.
      return false;
    }
  }

  async function unsubscribePush() {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) return;
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      }).catch(() => undefined);
      await subscription.unsubscribe();
    } catch {
      // Ignore: the endpoint is removed server-side on the next failed send.
    }
  }

  /** The checkbox controls whether this browser keeps a push subscription. */
  function togglePush(enabled: boolean) {
    setPushEnabled(enabled);
    void (enabled ? subscribePush() : unsubscribePush());
  }

  return createPortal(dialog, document.body);
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}
