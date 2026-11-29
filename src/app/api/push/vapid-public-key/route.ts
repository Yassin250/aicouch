import { NextResponse } from "next/server";

import { vapidPublicKeyValue } from "@/lib/push";

export const runtime = "nodejs";

export async function GET() {
  const publicKey = vapidPublicKeyValue();
  if (!publicKey) {
    return NextResponse.json(
      { error: "Push notifications are not configured on the server." },
      { status: 500 },
    );
  }

  return NextResponse.json({ publicKey });
}
