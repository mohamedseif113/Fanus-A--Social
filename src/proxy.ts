import createIntlMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { applyCookies, readProxySession } from "./lib/supabase/middleware";

const handleI18n = createIntlMiddleware(routing);

const publicPaths = new Set(["/login", "/signup", "/forgot-password", "/auth/callback"]);

function splitLocale(pathname: string) {
  const [, maybeLocale, ...rest] = pathname.split("/");
  if (maybeLocale === "tr" || maybeLocale === "en") {
    const path = `/${rest.join("/")}`.replace(/\/$/, "") || "/";
    return { locale: maybeLocale, path };
  }
  return { locale: routing.defaultLocale, path: pathname || "/" };
}

export default async function proxy(request: NextRequest) {
  const intlResponse = handleI18n(request);
  const session = await readProxySession(request);

  if (intlResponse.headers.get("location")) {
    return applyCookies(intlResponse, session.cookies);
  }

  const { locale, path } = splitLocale(request.nextUrl.pathname);
  const redirectTo = (nextPath: string) => {
    const url = request.nextUrl.clone();
    const [pathname, search = ""] = nextPath.split("?");
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    url.search = search ? `?${search}` : "";
    return applyCookies(NextResponse.redirect(url), session.cookies);
  };

  if (!session.configured) {
    if (path !== "/login") {
      return redirectTo("/login");
    }
    return applyCookies(intlResponse, session.cookies);
  }

  if (!session.schemaReady) {
    if (path !== "/login" && path !== "/auth/callback") {
      return redirectTo("/login?error=schema");
    }
    return applyCookies(intlResponse, session.cookies);
  }

  if (!session.userId && !publicPaths.has(path)) {
    return redirectTo("/login");
  }

  if (session.userId && !session.hasProfile && path !== "/setup" && path !== "/auth/callback") {
    return redirectTo("/setup");
  }

  if (session.userId && session.hasProfile && (path === "/login" || path === "/signup" || path === "/setup")) {
    return redirectTo("/");
  }

  return applyCookies(intlResponse, session.cookies);
}

export const config = {
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
