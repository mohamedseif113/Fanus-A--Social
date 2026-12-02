"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

const labels: Record<AppLocale, string> = {
  tr: "TR",
  en: "EN",
};

export function LanguageSwitcher() {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("Shell");

  return (
    <div
      role="group"
      aria-label={t("language")}
      className="flex h-9 items-center rounded-lg border border-border bg-card p-0.5"
    >
      {routing.locales.map((code) => {
        const selected = locale === code;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={selected}
            onClick={() => {
              router.replace(pathname, { locale: code });
            }}
            className={cn(
              "h-8 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selected && "bg-primary text-primary-foreground",
            )}
          >
            {labels[code]}
          </button>
        );
      })}
    </div>
  );
}
