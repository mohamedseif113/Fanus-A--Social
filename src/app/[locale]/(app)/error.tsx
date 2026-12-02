"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("Error");

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col items-start gap-4 rounded-xl border border-border bg-card p-6">
      <h1 className="text-lg font-semibold text-foreground">{t("title")}</h1>
      <p className="text-sm leading-6 text-muted-foreground">{t("description")}</p>
      <Button type="button" onClick={reset}>
        {t("action")}
      </Button>
    </div>
  );
}
