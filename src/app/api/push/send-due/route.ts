import { NextResponse } from "next/server";

import { deliverDueReminders } from "@/lib/push";
import { requireApiAdmin } from "@/lib/auth";

export const runtime = "nodejs";

function authorizeCron(request: Request): NextResponse | null {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return null;

  const authHeader = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${cronSecret}`;
  if (authHeader !== expected) {
    return NextResponse.json(
      { error: "Unauthorized cron request." },
      { status: 401 },
    );
  }
  return null;
}

/** Server-side scheduler for study reminders. Delivers every due, enabled and
 *  not-yet-notified reminder to the student's push subscriptions and marks it
 *  notified so it is never delivered twice.
 *
 *  Intended to be triggered by a cron job (for example every minute). Vercel
 *  Cron sends GET requests; local polling can use POST. Only an administrator
 *  may call it directly without the cron secret. */
export async function POST(request: Request) {
  const user = await requireApiAdmin();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const cronError = authorizeCron(request);
  if (cronError) return cronError;

  const result = await deliverDueReminders();
  return NextResponse.json({ ok: true, ...result });
}

export async function GET(request: Request) {
  const user = await requireApiAdmin();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const cronError = authorizeCron(request);
  if (cronError) return cronError;

  const result = await deliverDueReminders();
  return NextResponse.json({ ok: true, ...result });
}
