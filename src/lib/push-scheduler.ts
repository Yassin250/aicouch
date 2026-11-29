import "server-only";

import { deliverDueReminders } from "./push";

let intervalId: NodeJS.Timeout | null = null;
let started = false;

/** Starts a background interval that delivers due study reminders every minute.
 *  Safe to call multiple times; the scheduler only runs once per process.
 *
 *  Intended for long-running server deployments (`next start`). For serverless
 *  platforms (e.g. Vercel), use a cron job that calls
 *  `POST /api/push/send-due` every minute instead. */
export function startReminderScheduler(intervalMs = 15_000) {
  if (started) return;
  started = true;

  // Deliver any overdue reminders immediately on startup.
  void deliverDueReminders().catch(() => {
        // Swallow errors so the scheduler never crashes the app.
  });

  intervalId = setInterval(() => {
    void deliverDueReminders().catch(() => {
          // Swallow errors so the scheduler never crashes the app.
    });
  }, intervalMs);

  // Allow the process to exit even if the interval is still running.
  if (intervalId.unref) {
    intervalId.unref();
  }
}

/** Stops the scheduler. Primarily useful in tests. */
export function stopReminderScheduler() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
  started = false;
}
