"use client";

import { useAutoRefresh } from "@/components/planner-auto-refresh";
import { ReminderNotifier } from "@/components/reminder-notifier";

/**
 * Mounted once per signed-in session.
 *
 * Reminders and dashboard freshness are app-wide concerns, not planner-only:
 * a student sitting on the dashboard when a session falls due must see it, and
 * so must a student on the materials page. Mounting the notifier here means
 * there is exactly one poll loop and one service-worker registration per page,
 * instead of one per page that happened to import it.
 */
export function ReminderProvider({ role }: { role: string }) {
  const isStudent = role !== "ADMIN";
  useAutoRefresh();
  if (!isStudent) return null;
  return <ReminderNotifier />;
}
