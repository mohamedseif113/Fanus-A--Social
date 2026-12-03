import type { AppRole } from "@/types/database";
import { getAppSession, type ReadySession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export function canEdit(role: AppRole) {
  return role === "owner" || role === "admin" || role === "editor";
}

export function canApprove(role: AppRole) {
  return role === "owner" || role === "admin" || role === "approver";
}

export function canManage(role: AppRole) {
  return role === "owner" || role === "admin";
}

export async function workspaceContext(): Promise<
  | { ok: true; session: ReadySession; supabase: NonNullable<Awaited<ReturnType<typeof createClient>>> }
  | { ok: false; error: "unconfigured" | "anonymous" | "needs_setup" | "schema" }
> {
  const session = await getAppSession();
  if (session.status === "unconfigured") return { ok: false, error: "unconfigured" };
  if (session.status === "anonymous") return { ok: false, error: "anonymous" };
  if (session.status === "needs_setup") return { ok: false, error: "needs_setup" };
  if (session.status === "schema_unavailable") return { ok: false, error: "schema" };
  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "unconfigured" };
  return { ok: true, session, supabase };
}
