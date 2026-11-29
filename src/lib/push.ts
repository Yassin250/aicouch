import "server-only";

import webpush from "web-push";

import { db } from "./db";
import { logEvent } from "./events";
import { raiseDueNotifications } from "./notification-server";

const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;
const vapidEmail = process.env.VAPID_EMAIL ?? "mailto:study-coach@mku.ac.rw";

if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails(vapidEmail, vapidPublicKey, vapidPrivateKey);
}

/** How long a claim on a reminder is honoured before another cycle may retry
 *  it. Long enough to cover a slow push service, short enough that a crashed
 *  cycle does not strand a reminder. */
const CLAIM_TIMEOUT_MS = 2 * 60_000;

/** Reminders older than this are not worth notifying about any more (the
 *  student has almost certainly seen the planner). Keeps a server that was
 *  offline for a week from firing a burst of stale alerts. */
const MAX_REMINDER_AGE_MS = 6 * 60 * 60_000;

export type PushSubscriptionRow = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export function isPushConfigured() {
  return Boolean(vapidPublicKey && vapidPrivateKey);
}

export function vapidPublicKeyValue() {
  return vapidPublicKey ?? null;
}

type SendResult =
  | { ok: true; statusCode: number }
  | { ok: false; statusCode: number; expired: boolean; message: string };

/** Delivers a push notification to a single subscription.
 *
 *  "ok" means the push service accepted the message (HTTP 201). It does not
 *  prove the browser displayed it, which is why the server records a delivery
 *  row per subscription and the service worker de-duplicates on its side too. */
export async function sendPushDetailed(
  subscription: PushSubscriptionRow,
  payload: string,
): Promise<SendResult> {
  if (!isPushConfigured()) {
    return {
      ok: false,
      statusCode: 0,
      expired: false,
      message: "Web Push is not configured (missing VAPID keys).",
    };
  }

  try {
    const response = await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      payload,
    );
    return { ok: true, statusCode: response.statusCode };
  } catch (error) {
    const statusCode =
      error && typeof error === "object" && "statusCode" in error
        ? ((error as { statusCode?: number }).statusCode ?? 0)
        : 0;

    // 404 Gone / 410 Gone mean the subscription is dead and should be removed.
    if (statusCode === 404 || statusCode === 410) {
      await db.pushSubscription.deleteMany({
        where: { endpoint: subscription.endpoint },
      });
    }

    const message = String(
      (error as { message?: string })?.message ?? String(error ?? ""),
    );

    return {
      ok: false,
      statusCode,
      expired: statusCode === 404 || statusCode === 410,
      message,
    };
  }
}

/** Boolean wrapper kept for the test-notification endpoint. */
export async function sendPush(
  subscription: PushSubscriptionRow,
  payload: string,
): Promise<boolean> {
  const result = await sendPushDetailed(subscription, payload);
  return result.ok;
}

/**
 * Claims one due reminder for this cycle.
 *
 * The `updateMany` is the whole concurrency story: Postgres serialises the
 * rows, so of two overlapping scheduler cycles exactly one sees `count === 1`
 * and the other sees `count === 0`. Nothing is sent by the loser, and nothing
 * is marked as delivered by the winner until a push actually succeeds.
 *
 * A claim also expires, so a cycle that dies mid-send does not lose the
 * reminder forever: once `CLAIM_TIMEOUT_MS` has passed another cycle can
 * claim it again and retry.
 */
async function claimReminder(activityId: string, now: Date): Promise<boolean> {
  const staleClaimBefore = new Date(now.getTime() - CLAIM_TIMEOUT_MS);

  const { count } = await db.studyActivity.updateMany({
    where: {
      id: activityId,
      reminderEnabled: true,
      reminderNotified: false,
      status: { not: "DONE" },
      reminderAt: { lte: now },
      OR: [
        { reminderClaimedAt: null },
        { reminderClaimedAt: { lt: staleClaimBefore } },
      ],
    },
    data: { reminderClaimedAt: now },
  });

  return count === 1;
}

/** Marks a delivered reminder notified and records which devices received it,
 *  in a single transaction so the flags can never disagree. */
async function commitDelivery(
  activityId: string,
  deliveredEndpoints: string[],
  sentAt: Date,
): Promise<void> {
  await db.$transaction([
    db.studyActivity.update({
      where: { id: activityId },
      data: {
        reminderNotified: true,
        reminderClaimedAt: null,
        reminderLastNotifiedAt: sentAt,
      },
    }),
    ...deliveredEndpoints.map((endpoint) =>
      db.reminderDelivery.upsert({
        where: { activityId_endpoint: { activityId, endpoint } },
        update: {},
        create: { activityId, endpoint },
      }),
    ),
  ]);
}

/** Releases a claim so the next cycle retries immediately, without marking
 *  the reminder as delivered. */
async function releaseClaim(activityId: string): Promise<void> {
  await db.studyActivity.updateMany({
    where: { id: activityId, reminderNotified: false },
    data: { reminderClaimedAt: null },
  });
}

export type DeliverySummary = {
  sent: number;
  notified: number;
  failed: number;
  noSubscriptions: number;
  skippedReason?: string;
};

/**
 * Finds every due reminder that has not been delivered yet, pushes it once to
 * each of the student's subscriptions, and records the delivery.
 *
 * Multiple scheduler cycles may call this concurrently (the in-process
 * interval, the cron endpoint, and a manual admin trigger). Only one of them
 * can claim a given reminder, so a reminder is never pushed twice.
 */
export async function deliverDueReminders(): Promise<DeliverySummary> {
  const now = new Date();
  const summary: DeliverySummary = {
    sent: 0,
    notified: 0,
    failed: 0,
    noSubscriptions: 0,
  };

  if (!isPushConfigured()) {
    console.log("[push] deliverDueReminders: skipped (VAPID not configured).");
    return { ...summary, skippedReason: "push-not-configured" };
  }

  const due = await db.studyActivity.findMany({
    where: {
      reminderEnabled: true,
      reminderNotified: false,
      reminderAt: { lte: now, gte: new Date(now.getTime() - MAX_REMINDER_AGE_MS) },
      status: { not: "DONE" },
      OR: [
        { reminderClaimedAt: null },
        { reminderClaimedAt: { lt: new Date(now.getTime() - CLAIM_TIMEOUT_MS) } },
      ],
    },
    select: {
      id: true,
      title: true,
      reminderAt: true,
      plan: { select: { id: true, title: true, studentId: true } },
    },
    orderBy: { reminderAt: "asc" },
  });

  if (due.length === 0) return summary;

  console.log(
    `[push] deliverDueReminders: ${due.length} claimable reminder(s) at ${now.toISOString()}`,
  );

  for (const activity of due) {
    if (!(await claimReminder(activity.id, now))) {
      // Another cycle got there first; it owns delivery of this reminder.
      continue;
    }

    const studentId = activity.plan.studentId;
    const subscriptions = await db.pushSubscription.findMany({
      where: { studentId },
      select: { endpoint: true, p256dh: true, auth: true },
    });

    if (subscriptions.length === 0) {
      summary.noSubscriptions += 1;
      await releaseClaim(activity.id);
      console.log(
        `[push] Activity ${activity.id}: no push subscriptions; released claim for a later retry.`,
      );
      continue;
    }

    // The in-app notification is raised here too, so a student whose browser
    // cannot show a system notification still finds the reminder in the bell.
    // The insert is de-duplicated on (activityId, kind), so the open tab and
    // this scheduler can both run it without producing two notifications.
    await raiseDueNotifications(studentId).catch(() => 0);

    const body = JSON.stringify({
      title: "Study reminder",
      body: activity.title,
      url: "/planner",
      activityId: activity.id,
      reminderAt: activity.reminderAt?.toISOString() ?? null,
    });

    const deliveredEndpoints: string[] = [];

    for (const subscription of subscriptions) {
      const result = await sendPushDetailed(subscription, body);
      if (result.ok) {
        deliveredEndpoints.push(subscription.endpoint);
        summary.sent += 1;
      } else {
        void logEvent({
          category: "SYSTEM",
          level: "WARN",
          message: "Web Push delivery failed",
          detail: `Activity ${activity.id}: HTTP ${result.statusCode} ${result.message}`.slice(
            0,
            2000,
          ),
          userId: studentId,
        });
      }
    }

    if (deliveredEndpoints.length > 0) {
      await commitDelivery(activity.id, deliveredEndpoints, new Date());
      summary.notified += 1;

      void logEvent({
        category: "SYSTEM",
        level: "INFO",
        message: "Study reminder delivered",
        detail: `Activity ${activity.id}: "${activity.title}" → ${deliveredEndpoints.length}/${subscriptions.length} device(s)`,
        userId: studentId,
      });
    } else {
      // Nothing reached any device: keep it undelivered so the next cycle
      // retries, and drop the claim so the retry is immediate.
      summary.failed += 1;
      await releaseClaim(activity.id);
    }
  }

  return summary;
}

/**
 * Records that a browser displayed a reminder, and reports back which
 * reminders this device has already been shown.
 *
 * Acknowledge-then-dedup matters: the tab asks for the list first, and only
 * calls this after the browser actually accepted the notification. A failed
 * display therefore leaves the reminder eligible instead of silently losing it.
 */
export async function acknowledgeDeviceReminder(input: {
  activityId: string;
  studentId: string;
  endpoint: string;
  now?: Date;
}) {
  const activity = await db.studyActivity.findFirst({
    where: {
      id: input.activityId,
      plan: { studentId: input.studentId },
      reminderEnabled: true,
      status: { not: "DONE" },
    },
    select: { id: true },
  });

  if (!activity) return false;

  const now = input.now ?? new Date();

  await db.$transaction([
    db.reminderDelivery.upsert({
      where: {
        activityId_endpoint: {
          activityId: activity.id,
          endpoint: input.endpoint,
        },
      },
      update: {},
      create: { activityId: activity.id, endpoint: input.endpoint },
    }),
    // Reaching the student by any channel counts as "reached". This stops a
    // device that cannot render a system notification from retrying forever,
    // and stops a second tab from showing the same reminder again.
    //
    // `reminderNotified` must be set here too: the scheduler and the in-tab
    // notifier are two delivery paths for one event, and leaving the flag false
    // would let the scheduler send a Web Push for a reminder the student has
    // already seen on screen.
    db.studyActivity.update({
      where: { id: activity.id },
      data: {
        reminderNotified: true,
        reminderLastNotifiedAt: now,
        reminderClaimedAt: null,
      },
    }),
  ]);

  return true;
}

/** Reminder ids already shown on one device. */
export async function deliveredIdsForEndpoint(
  studentId: string,
  endpoint: string,
): Promise<string[]> {
  const rows = await db.reminderDelivery.findMany({
    where: { endpoint, activity: { plan: { studentId } } },
    select: { activityId: true },
  });
  return rows.map((row) => row.activityId);
}
