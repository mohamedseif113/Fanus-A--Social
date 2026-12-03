import "server-only";
import { graphUrl } from "./config";

export type GraphFailure = { ok: false; status: number; message: string; transient: boolean };
export type GraphSuccess<T> = { ok: true; data: T };

function transientStatus(status: number) {
  return status === 429 || status >= 500;
}

export async function graphRequest<T>(
  path: string,
  token: string,
  init?: { method?: string; body?: URLSearchParams },
): Promise<GraphSuccess<T> | GraphFailure> {
  const response = await fetch(graphUrl(path), {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${token}` },
    body: init?.body,
  });
  const payload = (await response.json().catch(() => null)) as { error?: { message?: string }; id?: string } | null;
  if (!response.ok || payload?.error) {
    return {
      ok: false,
      status: response.status,
      message: payload?.error?.message ?? `Meta request failed (${response.status}).`,
      transient: transientStatus(response.status),
    };
  }
  return { ok: true, data: payload as T };
}
