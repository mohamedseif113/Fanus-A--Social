import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ResetForm } from "@/components/auth/reset-form";
import { PageHeader } from "@/components/layout/page-header";
import { getRequestOrigin } from "@/lib/auth/request-origin";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Auth" });
  return { title: t("forgotTitle") };
}

export default async function ForgotPasswordPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Auth");
  const origin = await getRequestOrigin();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("forgotTitle")} description={t("forgotDescription")} />
      {getPublicSupabaseConfig().status === "ready" ? (
        <ResetForm locale={locale} origin={origin} />
      ) : (
        <p className="text-sm leading-6 text-muted-foreground">{t("notConfiguredBody")}</p>
      )}
    </div>
  );
}
