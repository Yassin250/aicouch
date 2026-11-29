import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { sendPushDetailed, isPushConfigured } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Sends one test push to each of the current student's subscriptions.
 *
 *  The response reports exactly what the push service said per subscription.
 *  It deliberately does not claim the browser displayed anything: only the
 *  service worker can know that, and only the student can confirm it.
 */
export async function POST() {
  const user = await requireApiUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  if (!isPushConfigured()) {
    return NextResponse.json(
      { error: "Web Push is not configured on the server." },
      { status: 500 },
    );
  }

  const subscriptions = await db.pushSubscription.findMany({
    where: { studentId: user.id },
    select: { endpoint: true, p256dh: true, auth: true },
  });

  if (subscriptions.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        sent: 0,
        error:
          'No push subscription found. Enable "Notify even when the browser is closed" first.',
      },
      { status: 400 },
    );
  }

  const payload = JSON.stringify({
    title: "Test reminder",
    body: "This is a test study reminder notification.",
    url: "/planner",
    activityId: null,
    test: true,
  });

  const results = [];
  let sent = 0;

  for (const subscription of subscriptions) {
    const result = await sendPushDetailed(subscription, payload);
    if (result.ok) sent += 1;
    results.push({
      endpoint: `${subscription.endpoint.slice(0, 40)}…`,
      ok: result.ok,
      statusCode: result.statusCode,
      expired: result.ok ? false : result.expired,
      error: result.ok ? null : result.message.slice(0, 300),
    });
  }

  return NextResponse.json({
    ok: sent === subscriptions.length,
    sent,
    subscriptionCount: subscriptions.length,
    results,
  });
}
