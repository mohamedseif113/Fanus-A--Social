import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import type { Database } from "@/types/database";
import type { AppRole } from "@/types/database";
import { getPublicSupabaseConfig } from "./env";

type CookieToSet = {
  name: string;
  value: string;
  options?: Parameters<NextResponse["cookies"]["set"]>[2];
};

export type ProxySession =
  | { configured: false; cookies: CookieToSet[] }
  | { configured: true; userId: string | null; hasProfile: boolean; schemaReady: boolean; cookies: CookieToSet[] };

export async function readProxySession(request: NextRequest): Promise<ProxySession> {
  const config = getPublicSupabaseConfig();
  if (config.status !== "ready") {
    return { configured: false, cookies: [] };
  }

  const cookiesToSet: CookieToSet[] = [];
  const supabase = createServerClient<Database>(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookies) {
        cookies.forEach(({ name, value }) => request.cookies.set(name, value));
        cookies.forEach((cookie) => cookiesToSet.push(cookie));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return { configured: true, userId: null, hasProfile: false, schemaReady: true, cookies: cookiesToSet };
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", data.user.id)
    .maybeSingle();

  if (error) {
    return {
      configured: true,
      userId: data.user.id,
      hasProfile: false,
      schemaReady: false,
      cookies: cookiesToSet,
    };
  }

  return {
    configured: true,
    userId: data.user.id,
    hasProfile: Boolean(profile),
    schemaReady: true,
    cookies: cookiesToSet,
  };
}

export function applyCookies(response: NextResponse, cookiesToSet: CookieToSet[]) {
  cookiesToSet.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, options);
  });
  return response;
}

export type { AppRole };
