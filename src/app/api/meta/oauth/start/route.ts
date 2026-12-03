import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getRequestOrigin } from "@/lib/auth/request-origin";
import { graphUrl, metaCredentials, metaScopes } from "@/lib/meta/config";
import { canManage, workspaceContext } from "@/lib/workspace/access";

export async function GET(request: Request) {
  const context = await workspaceContext();
  const origin = await getRequestOrigin();
  const locale = new URL(request.url).searchParams.get("locale") === "en" ? "en" : "tr";
  if (!origin) {
    return NextResponse.json({ error: "The app origin is not configured." }, { status: 400 });
  }
  if (!context.ok) {
    return NextResponse.redirect(new URL(`/${locale}/login`, origin));
  }
  if (!canManage(context.session.role)) {
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=forbidden`, origin));
  }
  const meta = metaCredentials();
  if (!meta) {
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=meta`, origin));
  }

  const state = randomBytes(24).toString("base64url");
  const stateHash = createHash("sha256").update(state).digest("hex");
  const { error } = await context.supabase.from("oauth_states").insert({
    organization_id: context.session.organizationId,
    user_id: context.session.userId,
    locale,
    state_hash: stateHash,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  if (error) {
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=schema`, origin));
  }

  const redirectUri = `${origin}/api/meta/oauth/callback`;
  const url = new URL(graphUrl("/dialog/oauth").replace("graph.facebook.com", "www.facebook.com"));
  url.searchParams.set("client_id", meta.appId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", metaScopes);
  url.searchParams.set("response_type", "code");
  return NextResponse.redirect(url);
}
