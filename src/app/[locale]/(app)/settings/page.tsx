import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/layout/page-header";
import { InviteForm } from "@/components/settings/invite-form";
import { RoleForm } from "@/components/settings/role-form";
import { WorkspaceSettingsForm } from "@/components/settings/workspace-settings-form";
import { getRequestOrigin } from "@/lib/auth/request-origin";
import { getAppSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, BrandProfile } from "@/types/database";

type Props = { params: Promise<{ locale: string }> };

const managerRoles: AppRole[] = ["owner", "admin", "editor", "approver", "viewer"];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Modules.settings" });
  return { title: t("title") };
}

export default async function SettingsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Settings");
  const t3 = await getTranslations("Phase3.settings");
  const heading = await getTranslations("Modules.settings");
  const session = await getAppSession();
  const origin = await getRequestOrigin();

  if (session.status !== "ready") {
    return <PageHeader title={heading("title")} description={heading("description")} />;
  }

  const supabase = await createClient();
  const orgResult = supabase
    ? await supabase
        .from("organizations")
        .select("timezone, max_social_accounts, require_approval, auto_publish_approved, weekly_strategy_enabled, weekly_strategy_day, weekly_report_enabled, brand_profile")
        .eq("id", session.organizationId)
        .maybeSingle()
    : { data: null, error: null };
  const membersResult = supabase
    ? await supabase
        .from("profiles")
        .select("id, full_name, role")
        .eq("organization_id", session.organizationId)
        .order("created_at")
    : { data: null, error: null };
  const invitesResult =
    supabase && (session.role === "owner" || session.role === "admin")
      ? await supabase
          .from("organization_invites")
          .select("id, email, role, expires_at, accepted_at")
          .eq("organization_id", session.organizationId)
          .order("created_at", { ascending: false })
      : { data: [], error: null };

  const canManage = session.role === "owner" || session.role === "admin";
  const assignableRoles = managerRoles.filter((role) => {
    if (session.role === "owner") {
      return true;
    }
    return role === "editor" || role === "approver" || role === "viewer";
  });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={heading("title")} description={heading("description")} />
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">{t("profile")}</h2>
        <div className="mt-4 text-sm">
          <p className="font-medium text-foreground">{session.fullName}</p>
          <p className="text-muted-foreground">{session.email}</p>
          <p className="mt-2 text-foreground">
            {session.organizationName}
            <span className="text-muted-foreground"> · {t(`roles.${session.role}`)}</span>
          </p>
        </div>
      </section>
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">{t3("title")}</h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">{t3("subtitle")}</p>
        {canManage && orgResult.data ? (
          <WorkspaceSettingsForm
            timezone={orgResult.data.timezone ?? "Europe/Istanbul"}
            maxSocialAccounts={orgResult.data.max_social_accounts ?? 3}
            requireApproval={orgResult.data.require_approval ?? true}
            autoPublishApproved={orgResult.data.auto_publish_approved ?? true}
            weeklyStrategyEnabled={orgResult.data.weekly_strategy_enabled ?? false}
            weeklyStrategyDay={orgResult.data.weekly_strategy_day ?? 1}
            weeklyReportEnabled={orgResult.data.weekly_report_enabled ?? false}
            brandProfile={(orgResult.data.brand_profile ?? {}) as BrandProfile}
          />
        ) : (
          <p className="text-sm text-muted-foreground">{t3("readOnly")}</p>
        )}
      </section>
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">{t("members")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("membersDescription")}</p>
        {membersResult.error || !membersResult.data ? (
          <p className="mt-4 text-sm text-muted-foreground">{t("noMembers")}</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {membersResult.data.map((member) => (
              <li key={member.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">{member.full_name}</p>
                  <p className="text-xs text-muted-foreground">{t(`roles.${member.role}`)}</p>
                </div>
                {canManage && member.id !== session.userId ? (
                  <RoleForm
                    locale={locale}
                    memberId={member.id}
                    currentRole={member.role}
                    roles={assignableRoles.includes(member.role) ? assignableRoles : [member.role, ...assignableRoles]}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      {canManage ? (
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">{t("invites")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("invitesDescription")}</p>
          <div className="mt-4">
            <InviteForm
              locale={locale}
              origin={origin}
              roles={assignableRoles.filter((role) => role !== "owner")}
            />
          </div>
          {invitesResult.error ? null : invitesResult.data && invitesResult.data.length > 0 ? (
            <ul className="mt-4 divide-y divide-border text-sm">
              {invitesResult.data.map((invite) => (
                <li key={invite.id} className="flex items-center justify-between gap-3 py-3">
                  <span>{invite.email}</span>
                  <span className="text-muted-foreground">
                    {t(`roles.${invite.role}`)} · {invite.accepted_at ? t("accepted") : t("pending")}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">{t("noInvites")}</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
