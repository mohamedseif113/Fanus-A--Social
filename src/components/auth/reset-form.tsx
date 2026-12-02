"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { requestPasswordReset, type AuthActionState } from "@/lib/auth/actions";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Field } from "./field";

const initialState: AuthActionState = {};

export function ResetForm({ locale, origin }: { locale: string; origin: string }) {
  const t = useTranslations("Auth");
  const [state, action, pending] = useActionState(requestPasswordReset, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="origin" value={origin} />
      <Field label={t("email")} name="email" type="email" autoComplete="email" />
      {state.error === "invalid" ? <p className="text-sm text-destructive">{t("invalidForm")}</p> : null}
      {state.error === "auth" ? <p className="text-sm text-destructive">{state.detail}</p> : null}
      <Button type="submit" disabled={pending}>
        {t("submitReset")}
      </Button>
      <Link href="/login" className="text-sm font-medium text-primary">
        {t("goToLogin")}
      </Link>
    </form>
  );
}
