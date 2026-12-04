export type MetaOAuthStage =
  | "missing_origin"
  | "unauthorized"
  | "meta_not_configured"
  | "provider_denied"
  | "missing_params"
  | "state_invalid_or_expired"
  | "short_lived_exchange"
  | "long_lived_exchange"
  | "pages_fetch"
  | "no_pages_returned"
  | "handoff_store";

export type MetaErrorShape = {
  message?: string;
  type?: string;
  code?: number;
  error_subcode?: number;
};

export function sanitizeProviderMessage(message: string | undefined | null): string | null {
  if (!message) return null;
  return message
    .replace(/(access_token|client_secret|code|fb_exchange_token)=[^\s&]+/gi, "$1=[redacted]")
    .slice(0, 200);
}

export function classifyPagesResult(input: {
  ok: boolean;
  status: number;
  data?: unknown[] | null;
  error?: MetaErrorShape | null;
}):
  | { kind: "ok"; count: number }
  | { kind: "empty" }
  | { kind: "api_error"; status: number; error: MetaErrorShape | null } {
  if (!input.ok || input.error || !Array.isArray(input.data)) {
    return { kind: "api_error", status: input.status, error: input.error ?? null };
  }
  if (input.data.length === 0) {
    return { kind: "empty" };
  }
  return { kind: "ok", count: input.data.length };
}

export function logMetaOAuthFailure(input: {
  stage: MetaOAuthStage;
  status?: number;
  error?: MetaErrorShape | null;
  dbCode?: string | null;
  detail?: string | null;
}) {
  console.error(
    "[meta-oauth]",
    JSON.stringify({
      stage: input.stage,
      status: input.status ?? null,
      providerCode: input.error?.code ?? null,
      providerSubcode: input.error?.error_subcode ?? null,
      providerType: input.error?.type ?? null,
      providerMessage: sanitizeProviderMessage(input.error?.message ?? input.detail),
      dbCode: input.dbCode ?? null,
    }),
  );
}
