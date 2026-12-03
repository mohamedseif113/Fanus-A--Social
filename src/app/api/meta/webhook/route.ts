import { NextResponse } from "next/server";
import { metaCredentials } from "@/lib/meta/config";
import { metaSignatureValid } from "@/lib/meta/signature";
import { createAdminClient } from "@/lib/supabase/admin";
import { processMetaWebhook } from "@/lib/inbox/process-webhook";

export async function GET(request: Request) {
  const meta = metaCredentials();
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (!meta?.verifyToken || mode !== "subscribe" || token !== meta.verifyToken || !challenge) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  return new NextResponse(challenge, { status: 200 });
}

export async function POST(request: Request) {
  const meta = metaCredentials();
  const raw = await request.text();
  if (!meta || !metaSignatureValid(meta.appSecret, raw, request.headers.get("x-hub-signature-256"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "server is not configured" }, { status: 500 });

  let payload: { entry?: { id?: string; time?: number }[] };
  try {
    payload = JSON.parse(raw) as { entry?: { id?: string; time?: number }[] };
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const freshEntries: unknown[] = [];
  for (const entry of payload.entry ?? []) {
    const externalId = `${entry.id ?? "unknown"}:${entry.time ?? raw.length}`;
    const { error } = await admin.from("webhook_events").insert({ provider: "meta", external_id: externalId });
    if (!error) {
      freshEntries.push(entry);
    }
  }
  if (freshEntries.length > 0) {
    await processMetaWebhook(admin, { ...payload, entry: freshEntries });
  }
  return NextResponse.json({ received: true });
}
