import { NextResponse } from "next/server";
import { runDuePublishJobs } from "@/lib/publishing/worker";

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await runDuePublishJobs());
}

export async function POST(request: Request) {
  return GET(request);
}
