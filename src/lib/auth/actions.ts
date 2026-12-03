"use server";

import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { getRequestOrigin } from "@/lib/auth/request-origin";
import { getAppSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";
import type { AppLocale } from "@/i18n/routing";
import type { AppRole } from "@/types/database";

const localeSchema = z.enum(["tr", "en"]);

const credentialsSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(8).max(200),
  locale: localeSchema,
});

export type AuthActionState = {
  error?: "not_configured" | "invalid" | "auth" | "schema";
  detail?: string;
  invitePath?: string;
};

function localeFrom(formData: FormData): AppLocale {
  const parsed = localeSchema.safeParse(formData.get("locale"));
  return parsed.success ? parsed.data : "tr";
}

function leave(locale: AppLocale, href: string): never {
  redirect({ href, locale });
  throw new Error("Redirect failed.");
}

async function leaveForCurrentSession(locale: AppLocale): Promise<never> {
  const session = await getAppSession();
  if (session.status === "needs_setup") {
    leave(locale, "/setup");
  }
  if (session.status === "schema_unavailable") {
    leave(locale, "/login?error=schema");
  }
  leave(locale, "/");
}

export async function signIn(_: AuthActionState, formData: FormData): Promise<AuthActionState> {
  if (getPublicSupabaseConfig().status !== "ready") {
    return { error: "not_configured" };
  }

  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    locale: formData.get("locale"),
  });
  if (!parsed.success) {
    return { error: "invalid" };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: "not_configured" };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    return { error: "auth", detail: error.message };
  }

  await leaveForCurrentSession(parsed.data.locale);
  return { error: "auth" };
}

export async function signUp(_: AuthActionState, formData: FormData): Promise<AuthActionState> {
  if (getPublicSupabaseConfig().status !== "ready") {
    return { error: "not_configured" };
  }

  const parsed = credentialsSchema
    .extend({
      fullName: z.string().trim().min(1).max(120),
      organizationName: z.string().trim().max(120).optional(),
      inviteToken: z.string().trim().max(200).optional(),
    })
    .safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
      locale: formData.get("locale"),
      fullName: formData.get("fullName"),
      organizationName: formData.get("organizationName") || undefined,
      inviteToken: formData.get("inviteToken") || undefined,
    });

  if (!parsed.success) {
    return { error: "invalid" };
  }

  const inviteToken = parsed.data.inviteToken || undefined;
  const organizationName = inviteToken ? undefined : parsed.data.organizationName;
  if (!inviteToken && (!organizationName || organizationName.length < 2)) {
    return { error: "invalid" };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: "not_configured" };
  }

  const origin = await getRequestOrigin();
  const emailRedirectTo = origin
    ? `${origin}/${parsed.data.locale}/auth/callback`
    : undefined;

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo,
      data: {
        full_name: parsed.data.fullName,
        organization_name: organizationName ?? "",
        invite_token: inviteToken ?? "",
      },
    },
  });

  if (error) {
    return { error: "auth" };
  }

  if (!data.session) {
    leave(parsed.data.locale, "/login?notice=confirm");
  }

  await leaveForCurrentSession(parsed.data.locale);
  return { error: "auth" };
}

export async function completeSetup(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = z
    .object({
      locale: localeSchema,
      fullName: z.string().trim().min(1).max(120),
      organizationName: z.string().trim().min(2).max(120),
    })
    .safeParse({
      locale: formData.get("locale"),
      fullName: formData.get("fullName"),
      organizationName: formData.get("organizationName"),
    });

  if (!parsed.success) {
    return { error: "invalid" };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: "not_configured" };
  }

  const { error } = await supabase.rpc("bootstrap_workspace", {
    org_name: parsed.data.organizationName,
    full_name: parsed.data.fullName,
  });

  if (error) {
    return { error: "schema", detail: error.message };
  }

  leave(parsed.data.locale, "/");
}

export async function requestPasswordReset(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  if (getPublicSupabaseConfig().status !== "ready") {
    return { error: "not_configured" };
  }

  const parsed = z
    .object({
      email: z.string().trim().email().max(200),
      locale: localeSchema,
    })
    .safeParse({
      email: formData.get("email"),
      locale: formData.get("locale"),
    });

  if (!parsed.success) {
    return { error: "invalid" };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: "not_configured" };
  }

  const origin = await getRequestOrigin();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: origin ? `${origin}/${parsed.data.locale}/auth/callback` : undefined,
  });

  leave(parsed.data.locale, "/login?notice=reset");
}

const inviteRoles = ["admin", "editor", "approver", "viewer"] as const;

export async function createInvite(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = z
    .object({
      email: z.string().trim().email().max(200),
      role: z.enum(inviteRoles),
      locale: localeSchema,
    })
    .safeParse({
      email: formData.get("email"),
      role: formData.get("role"),
      locale: formData.get("locale"),
    });

  if (!parsed.success) {
    return { error: "invalid" };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: "not_configured" };
  }

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return { error: "auth" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("organization_id, role")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return { error: "schema" };
  }

  if (profile.role !== "owner" && profile.role !== "admin") {
    return { error: "auth" };
  }

  if (profile.role === "admin" && parsed.data.role === "admin") {
    return { error: "auth" };
  }

  const origin = await getRequestOrigin();
  if (!origin) {
    return { error: "schema" };
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { error } = await supabase.from("organization_invites").insert({
    organization_id: profile.organization_id,
    email: parsed.data.email.toLowerCase(),
    role: parsed.data.role,
    token_hash: tokenHash,
    invited_by: userData.user.id,
    expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString(),
  }).select("id");

  if (error) {
    return { error: "schema" };
  }

  const invitePath = `${origin}/${parsed.data.locale}/signup?invite=${token}`;
  return { invitePath };
}

export async function updateMemberRole(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = z
    .object({
      memberId: z.string().uuid(),
      role: z.enum(["owner", "admin", "editor", "approver", "viewer"]),
      locale: localeSchema,
    })
    .safeParse({
      memberId: formData.get("memberId"),
      role: formData.get("role"),
      locale: formData.get("locale"),
    });

  if (!parsed.success) {
    return { error: "invalid" };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: "not_configured" };
  }

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user || userData.user.id === parsed.data.memberId) {
    return { error: "auth" };
  }

  const { data: actor, error: actorError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (actorError || !actor || (actor.role !== "owner" && actor.role !== "admin")) {
    return { error: "auth" };
  }

  if (actor.role === "admin" && (parsed.data.role === "owner" || parsed.data.role === "admin")) {
    return { error: "auth" };
  }

  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ role: parsed.data.role as AppRole })
    .eq("id", parsed.data.memberId)
    .select("id");

  if (error || !updated?.length) {
    return { error: "auth" };
  }

  leave(parsed.data.locale, "/settings");
}

export async function signOut(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await createClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  leave(locale, "/login");
}
