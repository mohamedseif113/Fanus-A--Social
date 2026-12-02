"use client";

import { useTranslations } from "next-intl";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("Shell");

  return (
    <div className="flex items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
          <path
            d="M12 4.5v10.2M8.6 7.6h6.8M7.4 14.8h9.2M9.4 17.6h5.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      </span>
      {compact ? null : (
        <span className="min-w-0">
          <span className="block text-sm font-semibold tracking-[0.14em] text-sidebar-foreground">
            {t("product")}
            <span className="ml-1 text-primary">{t("mark")}</span>
          </span>
          <span className="block text-xs text-muted-foreground">{t("tagline")}</span>
        </span>
      )}
    </div>
  );
}
