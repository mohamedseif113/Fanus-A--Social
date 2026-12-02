"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { signUp, type AuthActionState } from "@/lib/auth/actions";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Field } from "./field";

const initialState: AuthActionState = {};

export function SignupForm({
  locale,
  origin,
  inviteToken,
}: {
  locale: string;
  origin: string;
  inviteToken?: string;
}) {
  const t = useTranslations("Auth");
  const [state, action, pending] = useActionState(signUp, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="origin" value={origin} />
      {inviteToken ? <input type="hidden" name="inviteToken" value={inviteToken} /> : null}
      <Field label={t("fullName")} name="fullName" autoComplete="name" />
      {inviteToken ? null : <Field label={t("organization")} name="organizationName" autoComplete="organization" />}
      <Field label={t("email")} name="email" type="email" autoComplete="email" />
      <Field label={t("password")} name="password" type="password" autoComplete="new-password" />
      {state.error === "invalid" ? <p className="text-sm text-destructive">{t("invalidForm")}</p> : null}
      {state.error === "auth" || state.error === "schema" ? (
        <p className="text-sm text-destructive">{state.detail ?? t("schemaError")}</p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {t("submitSignup")}
      </Button>
      <Link href="/login" className="text-sm font-medium text-primary">
        {t("goToLogin")}
      </Link>
    </form>
  );
}
