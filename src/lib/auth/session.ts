import type { AppRole } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";

export type ReadySession = {
  status: "ready";
  userId: string;
  email: string;
  fullName: string;
  role: AppRole;
  organizationId: string;
  organizationName: string;
};

export type AppSession =
  | { status: "unconfigured" }
  | { status: "anonymous" }
  | { status: "needs_setup"; userId: string; email: string }
  | { status: "schema_unavailable" }
  | ReadySession;

export async function getAppSession(): Promise<AppSession> {
  if (getPublicSupabaseConfig().status !== "ready") {
    return { status: "unconfigured" };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { status: "unconfigured" };
  }

  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return { status: "anonymous" };
  }

  const email = data.user.email ?? "";
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, full_name, role, organization_id")
    .eq("id", data.user.id)
    .maybeSingle();

  if (error) {
    return { status: "schema_unavailable" };
  }

  if (!profile) {
    return { status: "needs_setup", userId: data.user.id, email };
  }

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("name")
    .eq("id", profile.organization_id)
    .maybeSingle();

  if (organizationError || !organization) {
    return { status: "schema_unavailable" };
  }

  return {
    status: "ready",
    userId: data.user.id,
    email,
    fullName: profile.full_name,
    role: profile.role,
    organizationId: profile.organization_id,
    organizationName: organization.name,
  };
}
