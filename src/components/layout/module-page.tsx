import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { PageHeader } from "./page-header";

export const moduleKeys = [
  "accounts",
  "studio",
  "images",
  "calendar",
  "publishing",
  "analytics",
  "settings",
] as const;

export type ModuleKey = (typeof moduleKeys)[number];

export async function moduleMetadata(locale: string, moduleKey: ModuleKey): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: `Modules.${moduleKey}` });
  return { title: t("title") };
}

export async function ModulePage({
  locale,
  moduleKey,
}: {
  locale: string;
  moduleKey: ModuleKey;
}) {
  setRequestLocale(locale);
  const t = await getTranslations("Modules");
  const copy = await getTranslations(`Modules.${moduleKey}`);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <PageHeader meta={t("phase")} title={copy("title")} description={copy("description")} />
      <div className="rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
        <p className="text-sm font-medium text-foreground">{copy("title")}</p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
          {copy("description")}
        </p>
      </div>
    </div>
  );
}
