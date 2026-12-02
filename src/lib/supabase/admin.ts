import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getPublicSupabaseConfig } from "./env";

export function hasServiceRoleKey(): boolean {
  return getServiceRoleKey() !== null;
}

function getServiceRoleKey(): string | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (key.length <= 20) {
    return null;
  }
  return key;
}

/**
 * Service-role client. Server only. Do not import this from a Client Component.
 * Phase 1 request handlers use the signed-in user client instead.
 */
export function createAdminClient() {
  const config = getPublicSupabaseConfig();
  const serviceRoleKey = getServiceRoleKey();
  if (config.status !== "ready" || !serviceRoleKey) {
    return null;
  }

  return createClient<Database>(config.url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
