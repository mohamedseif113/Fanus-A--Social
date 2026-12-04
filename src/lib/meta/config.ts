import "server-only";
import { encryptionReady } from "@/lib/crypto/tokens";
import { metaScopes, metaScopesList, pagesFieldsForScopes } from "./scopes";

const graphVersion = "v21.0";

export function graphUrl(path: string) {
  return `https://graph.facebook.com/${graphVersion}${path.startsWith("/") ? path : `/${path}`}`;
}

export function metaPublicStatus() {
  const missing = ["META_APP_ID", "META_APP_SECRET"].filter((name) => !process.env[name]?.trim());
  if (!encryptionReady()) {
    missing.push("TOKEN_ENCRYPTION_KEY");
  }
  return { configured: missing.length === 0, missing };
}

export function metaCredentials() {
  const status = metaPublicStatus();
  if (!status.configured) {
    return null;
  }
  return {
    appId: process.env.META_APP_ID!.trim(),
    appSecret: process.env.META_APP_SECRET!.trim(),
    verifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() ?? "",
  };
}

// Re-export Facebook Pages scopes; add pages_messaging / instagram_* only after enabling them in Meta App Review.
export { metaScopes, metaScopesList, pagesFieldsForScopes };
