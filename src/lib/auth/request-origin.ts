import { headers } from "next/headers";

export async function getRequestOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "https:" || url.protocol === "http:") {
        return url.origin;
      }
    } catch {
      return "";
    }
  }

  const headerStore = await headers();
  const proto = headerStore.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? "http";
  const host = (headerStore.get("x-forwarded-host") ?? headerStore.get("host"))?.split(",")[0]?.trim() ?? "";
  if ((proto !== "http" && proto !== "https") || !/^[A-Za-z0-9.-]+(?::\d+)?$/.test(host)) {
    return "";
  }
  return `${proto}://${host}`;
}
