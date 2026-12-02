"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { completeSetup, signOut, type AuthActionState } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { Field } from "./field";

const initialState: AuthActionState = {};

export function SetupForm({ locale }: { locale: string }) {
  const t = useTranslations("Auth");
  const [state, action, pending] = useActionState(completeSetup, initialState);

  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="locale" value={locale} />
        <Field label={t("fullName")} name="fullName" autoComplete="name" />
        <Field label={t("organization")} name="organizationName" autoComplete="organization" />
        {state.error ? <p className="text-sm text-destructive">{state.detail ?? t("invalidForm")}</p> : null}
        <Button type="submit" disabled={pending}>
          {t("submitSetup")}
        </Button>
      </form>
      <form action={signOut}>
        <input type="hidden" name="locale" value={locale} />
        <Button type="submit" variant="ghost">
          {t("goToLogin")}
        </Button>
      </form>
    </div>
  );
}
