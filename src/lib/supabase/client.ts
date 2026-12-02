"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { getPublicSupabaseConfig } from "./env";

export function createBrowserSupabaseClient() {
  const config = getPublicSupabaseConfig();
  if (config.status !== "ready") {
    throw new Error("Supabase is not configured.");
  }

  return createBrowserClient<Database>(config.url, config.anonKey);
}
