import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LoginForm } from "@/components/auth/login-form";
import { PageHeader } from "@/components/layout/page-header";
import { getRequestOrigin } from "@/lib/auth/request-origin";
import { hasServiceRoleKey } from "@/lib/supabase/admin";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Auth" });
  return { title: t("loginTitle") };
}

export default async function LoginPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("Auth");
  const config = getPublicSupabaseConfig();
  const origin = await getRequestOrigin();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("loginTitle")} description={t("loginDescription")} />
      {config.status !== "ready" ? (
        <div className="flex flex-col gap-3 text-sm leading-6 text-muted-foreground">
          <p className="font-medium text-foreground">
            {config.status === "invalid" ? t("invalidConfig") : t("notConfiguredTitle")}
          </p>
          <p>{t("notConfiguredBody")}</p>
          <p className="font-medium text-foreground">{t("requiredEnv")}</p>
          <ul className="list-disc pl-5">
            <li>NEXT_PUBLIC_SUPABASE_URL</li>
            <li>NEXT_PUBLIC_SUPABASE_ANON_KEY</li>
            <li>SUPABASE_SERVICE_ROLE_KEY</li>
          </ul>
        </div>
      ) : (
        <>
          {query.error === "schema" ? <p className="text-sm text-destructive">{t("schemaError")}</p> : null}
          {query.notice === "confirm" ? <p className="text-sm text-muted-foreground">{t("confirmNotice")}</p> : null}
          {query.notice === "reset" ? <p className="text-sm text-muted-foreground">{t("resetNotice")}</p> : null}
          <p className="text-sm text-muted-foreground">
            {hasServiceRoleKey() ? t("serviceRoleReady") : t("serviceRoleMissing")}
          </p>
          <LoginForm locale={locale} origin={origin} />
        </>
      )}
    </div>
  );
}
