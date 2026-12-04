import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getRequestOrigin } from "@/lib/auth/request-origin";
import { encryptSecret, encryptionReady } from "@/lib/crypto/tokens";
import { graphUrl, metaCredentials, metaScopesList, pagesFieldsForScopes } from "@/lib/meta/config";
import { classifyPagesResult, logMetaOAuthFailure, type MetaErrorShape } from "@/lib/meta/oauth-diagnostics";
import { canManage, workspaceContext } from "@/lib/workspace/access";

type PageAccount = {
  id: string;
  name: string;
  access_token: string;
  instagram_business_account?: { id: string; username?: string; name?: string };
};

type TokenResponse = {
  access_token?: string;
  expires_in?: number;
  error?: MetaErrorShape;
};

export async function GET(request: Request) {
  const origin = await getRequestOrigin();
  const url = new URL(request.url);
  if (!origin) {
    logMetaOAuthFailure({ stage: "missing_origin" });
    return NextResponse.redirect(new URL("/tr/accounts?error=oauth&stage=missing_origin", url.origin));
  }

  const context = await workspaceContext();
  if (!context.ok || !canManage(context.session.role)) {
    logMetaOAuthFailure({
      stage: "unauthorized",
      detail: context.ok ? "role_forbidden" : context.error,
    });
    return NextResponse.redirect(new URL("/tr/login", origin));
  }
  const meta = metaCredentials();
  if (!meta || !encryptionReady()) {
    logMetaOAuthFailure({ stage: "meta_not_configured" });
    return NextResponse.redirect(new URL("/tr/accounts?error=meta&stage=meta_not_configured", origin));
  }

  const providerError = url.searchParams.get("error");
  if (providerError) {
    logMetaOAuthFailure({
      stage: "provider_denied",
      detail: `${providerError}: ${url.searchParams.get("error_reason") ?? url.searchParams.get("error_description") ?? ""}`,
    });
    return NextResponse.redirect(new URL("/tr/accounts?error=oauth&stage=provider_denied", origin));
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) {
    logMetaOAuthFailure({ stage: "missing_params" });
    return NextResponse.redirect(new URL("/tr/accounts?error=oauth&stage=missing_params", origin));
  }

  const stateHash = createHash("sha256").update(state).digest("hex");
  const { data: saved, error: stateError } = await context.supabase
    .from("oauth_states")
    .select("id, locale, expires_at")
    .eq("state_hash", stateHash)
    .eq("user_id", context.session.userId)
    .maybeSingle();
  await context.supabase.from("oauth_states").delete().eq("state_hash", stateHash);
  const locale = saved?.locale === "en" ? "en" : "tr";
  if (stateError || !saved || new Date(saved.expires_at).getTime() < Date.now()) {
    logMetaOAuthFailure({
      stage: "state_invalid_or_expired",
      dbCode: stateError?.code ?? null,
      detail: !saved ? "state_not_found" : "state_expired",
    });
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=oauth&stage=state_invalid_or_expired`, origin));
  }

  const redirectUri = `${origin}/api/meta/oauth/callback`;
  const shortLived = await fetch(
    `${graphUrl("/oauth/access_token")}?client_id=${meta.appId}&client_secret=${meta.appSecret}&redirect_uri=${encodeURIComponent(redirectUri)}&code=${encodeURIComponent(code)}`,
  );
  const shortPayload = (await shortLived.json().catch(() => null)) as TokenResponse | null;
  if (!shortLived.ok || !shortPayload?.access_token) {
    logMetaOAuthFailure({
      stage: "short_lived_exchange",
      status: shortLived.status,
      error: shortPayload?.error ?? null,
    });
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=oauth&stage=short_lived_exchange`, origin));
  }

  const longLived = await fetch(
    `${graphUrl("/oauth/access_token")}?grant_type=fb_exchange_token&client_id=${meta.appId}&client_secret=${meta.appSecret}&fb_exchange_token=${encodeURIComponent(shortPayload.access_token)}`,
  );
  const longPayload = (await longLived.json().catch(() => null)) as TokenResponse | null;
  if (!longLived.ok || !longPayload?.access_token) {
    logMetaOAuthFailure({
      stage: "long_lived_exchange",
      status: longLived.status,
      error: longPayload?.error ?? null,
    });
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=oauth&stage=long_lived_exchange`, origin));
  }

  const userToken = longPayload.access_token;
  const pageFields = pagesFieldsForScopes(metaScopesList);
  const pagesResponse = await fetch(
    `${graphUrl("/me/accounts")}?fields=${pageFields}`,
    { headers: { Authorization: `Bearer ${userToken}` } },
  );
  const pagesPayload = (await pagesResponse.json().catch(() => null)) as {
    data?: PageAccount[];
    error?: MetaErrorShape;
  } | null;

  const pagesCheck = classifyPagesResult({
    ok: pagesResponse.ok,
    status: pagesResponse.status,
    data: pagesPayload?.data ?? null,
    error: pagesPayload?.error ?? null,
  });

  if (pagesCheck.kind === "api_error") {
    logMetaOAuthFailure({
      stage: "pages_fetch",
      status: pagesCheck.status,
      error: pagesCheck.error,
    });
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=oauth&stage=pages_fetch`, origin));
  }

  if (pagesCheck.kind === "empty") {
    logMetaOAuthFailure({
      stage: "no_pages_returned",
      status: pagesResponse.status,
      detail: "User authorized OAuth but /me/accounts returned 0 Facebook Pages.",
    });
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=no_pages&stage=no_pages_returned`, origin));
  }

  const handoff = {
    userToken,
    userTokenExpiresAt: longPayload.expires_in ? new Date(Date.now() + longPayload.expires_in * 1000).toISOString() : null,
    pages: (pagesPayload?.data ?? []).map((page) => ({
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
  const { data: stored, error: handoffError } = await context.supabase
    .from("oauth_handoffs")
    .insert({
      organization_id: context.session.organizationId,
      user_id: context.session.userId,
      payload_ciphertext: encryptSecret(JSON.stringify(handoff)),
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    })
    .select("id")
    .single();
  if (handoffError || !stored) {
    logMetaOAuthFailure({
      stage: "handoff_store",
      dbCode: handoffError?.code ?? null,
      detail: handoffError?.message ?? "handoff_insert_failed",
    });
    return NextResponse.redirect(new URL(`/${locale}/accounts?error=schema&stage=handoff_store`, origin));
  }
  return NextResponse.redirect(new URL(`/${locale}/accounts?handoff=${stored.id}`, origin));
}
