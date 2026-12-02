import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import type { Database } from "@/types/database";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";

export async function GET(request: NextRequest) {
  const url = request.nextUrl.clone();
  const locale = url.pathname.split("/")[1] === "en" ? "en" : "tr";
  const code = url.searchParams.get("code");
  const config = getPublicSupabaseConfig();
  const destination = new URL(`/${locale}`, url.origin);

  if (!code || code.length < 8 || code.length > 2048 || config.status !== "ready") {
    destination.pathname = `/${locale}/login`;
    return NextResponse.redirect(destination);
  }

  let response = NextResponse.redirect(destination);
  const supabase = createServerClient<Database>(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    const failed = new URL(`/${locale}/login`, url.origin);
    failed.searchParams.set("error", "callback");
    response = NextResponse.redirect(failed);
  }

  return response;
}
