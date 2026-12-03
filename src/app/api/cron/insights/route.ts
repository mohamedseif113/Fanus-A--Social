import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptionReady } from "@/lib/crypto/tokens";
import { collectInsightsForOrg } from "@/lib/analytics/insights";

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin || !encryptionReady()) {
    return NextResponse.json({ error: "Insights collection is not configured." }, { status: 500 });
  }
  const result = await collectInsightsForOrg(admin);
  return NextResponse.json({
    stored: result.accountSnapshotsStored,
    postSnapshotsStored: result.postSnapshotsStored,
    errors: result.errors,
  });
}

export async function POST(request: Request) {
  return GET(request);
}
