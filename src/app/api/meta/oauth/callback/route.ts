import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getRequestOrigin } from "@/lib/auth/request-origin";
import { encryptSecret, encryptionReady } from "@/lib/crypto/tokens";
import { graphUrl, metaCredentials, metaScopesList, pagesFieldsForScopes } from "@/lib/meta/config";
import { canManage, workspaceContext } from "@/lib/workspace/access";

type PageAccount = {
  id: string;
  name: string;
  access_token: string;
  instagram_business_account?: { id: string; username?: string; name?: string };
};

export async function GET(request: Request) {
  const origin = await getRequestOrigin();
  const url = new URL(request.url);
  const fallback = new URL("/tr/accounts?error=oauth", origin || url.origin);
  if (!origin) return NextResponse.redirect(fallback);

  const context = await workspaceContext();
  if (!context.ok || !canManage(context.session.role)) {
    return NextResponse.redirect(new URL("/tr/login", origin));
  }
  const meta = metaCredentials();
  if (!meta || !encryptionReady()) {
    return NextResponse.redirect(new URL("/tr/accounts?error=meta", origin));
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) {
    return NextResponse.redirect(new URL("/tr/accounts?error=oauth", origin));
  }
  const stateHash = createHash("sha256").update(state).digest("hex");
  const { data: saved } = await context.supabase
    .from("oauth_states")
    .select("id, locale, expires_at")
    .eq("state_hash", stateHash)
    .eq("user_id", context.session.userId)
    .maybeSingle();
  await context.supabase.from("oauth_states").delete().eq("state_hash", stateHash);
  const locale = saved?.locale === "en" ? "en" : "tr";
  if (!saved || new Date(saved.expires_at).getTime() < Date.now()) {
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=oauth`, origin));
  }

  const redirectUri = `${origin}/api/meta/oauth/callback`;
  const shortLived = await fetch(
    `${graphUrl("/oauth/access_token")}?client_id=${meta.appId}&client_secret=${meta.appSecret}&redirect_uri=${encodeURIComponent(redirectUri)}&code=${encodeURIComponent(code)}`,
  );
  const shortPayload = (await shortLived.json().catch(() => null)) as { access_token?: string; error?: { message?: string } } | null;
  if (!shortLived.ok || !shortPayload?.access_token) {
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=oauth`, origin));
  }
  const longLived = await fetch(
    `${graphUrl("/oauth/access_token")}?grant_type=fb_exchange_token&client_id=${meta.appId}&client_secret=${meta.appSecret}&fb_exchange_token=${encodeURIComponent(shortPayload.access_token)}`,
  );
  const longPayload = (await longLived.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
  const userToken = longPayload?.access_token ?? shortPayload.access_token;
  const pageFields = pagesFieldsForScopes(metaScopesList);
  const pagesResponse = await fetch(
    `${graphUrl("/me/accounts")}?fields=${pageFields}`,
    { headers: { Authorization: `Bearer ${userToken}` } },
  );
  const pagesPayload = (await pagesResponse.json().catch(() => null)) as { data?: PageAccount[]; error?: { message?: string } } | null;
  if (!pagesResponse.ok || !pagesPayload?.data) {
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=oauth`, origin));
  }

  const handoff = {
    userToken,
    userTokenExpiresAt: longPayload?.expires_in ? new Date(Date.now() + longPayload.expires_in * 1000).toISOString() : null,
    pages: pagesPayload.data.map((page) => ({
      id: page.id,
      name: page.name,
      accessToken: page.access_token,
      instagram: page.instagram_business_account
        ? {
            id: page.instagram_business_account.id,
            username: page.instagram_business_account.username ?? null,
            name: page.instagram_business_account.name ?? page.name,
          }
        : null,
    })),
  };
  const { data: stored, error } = await context.supabase
    .from("oauth_handoffs")
    .insert({
      organization_id: context.session.organizationId,
      user_id: context.session.userId,
      payload_ciphertext: encryptSecret(JSON.stringify(handoff)),
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    })
    .select("id")
    .single();
  if (error || !stored) {
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=schema`, origin));
  }
  return NextResponse.redirect(new URL(`/${locale}/accounts?handoff=${stored.id}`, origin));
}
