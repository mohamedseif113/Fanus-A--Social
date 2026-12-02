"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { signIn, type AuthActionState } from "@/lib/auth/actions";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Field } from "./field";

const initialState: AuthActionState = {};

export function LoginForm({ locale, origin }: { locale: string; origin: string }) {
  const t = useTranslations("Auth");
  const [state, action, pending] = useActionState(signIn, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="origin" value={origin} />
      <Field label={t("email")} name="email" type="email" autoComplete="email" />
      <Field label={t("password")} name="password" type="password" autoComplete="current-password" />
      {state.error === "invalid" ? <p className="text-sm text-destructive">{t("invalidForm")}</p> : null}
      {state.error === "auth" ? <p className="text-sm text-destructive">{state.detail}</p> : null}
      <Button type="submit" disabled={pending}>
        {t("submitLogin")}
      </Button>
      <div className="flex items-center justify-between text-sm">
        <Link href="/forgot-password" className="text-muted-foreground hover:text-foreground">
          {t("forgot")}
        </Link>
        <Link href="/signup" className="font-medium text-primary">
          {t("goToSignup")}
        </Link>
      </div>
    </form>
  );
}
