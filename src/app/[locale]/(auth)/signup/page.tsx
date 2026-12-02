import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignupForm } from "@/components/auth/signup-form";
import { PageHeader } from "@/components/layout/page-header";
import { getRequestOrigin } from "@/lib/auth/request-origin";
import { createClient } from "@/lib/supabase/server";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";
import type { AppRole } from "@/types/database";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ invite?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Auth" });
  return { title: t("signupTitle") };
}

export default async function SignupPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("Auth");
  const roles = await getTranslations("Settings.roles");
  const config = getPublicSupabaseConfig();
  const origin = await getRequestOrigin();
  const inviteToken = query.invite?.trim() || undefined;

  let invite: { organization_name: string; role: AppRole } | null = null;
  if (inviteToken && config.status === "ready") {
    const supabase = await createClient();
    if (supabase) {
      const { data } = await supabase.rpc("lookup_invite", { token: inviteToken });
      invite = data?.[0] ?? null;
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={invite ? t("inviteTitle") : t("signupTitle")}
        description={
          invite
            ? t("inviteDescription", {
                organization: invite.organization_name,
                role: roles(invite.role),
              })
            : t("signupDescription")
        }
      />
      {config.status !== "ready" ? (
        <p className="text-sm leading-6 text-muted-foreground">{t("notConfiguredBody")}</p>
      ) : (
        <>
          {inviteToken && !invite ? <p className="text-sm text-destructive">{t("inviteInvalid")}</p> : null}
          <SignupForm locale={locale} origin={origin} inviteToken={invite ? inviteToken : undefined} />
        </>
      )}
    </div>
  );
}
