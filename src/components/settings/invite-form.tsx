"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { createInvite, type AuthActionState } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import type { AppRole } from "@/types/database";

const initialState: AuthActionState = {};

export function InviteForm({
  locale,
  origin,
  roles,
}: {
  locale: string;
  origin: string;
  roles: AppRole[];
}) {
  const t = useTranslations("Settings");
  const auth = useTranslations("Auth");
  const [state, action, pending] = useActionState(createInvite, initialState);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="origin" value={origin} />
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("inviteEmail")}</span>
        <input
          name="email"
          type="email"
          required
          className="h-10 rounded-md border border-border bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("inviteRole")}</span>
        <select
          name="role"
          className="h-10 rounded-md border border-border bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          defaultValue={roles[0]}
        >
          {roles.map((role) => (
            <option key={role} value={role}>
              {t(`roles.${role}`)}
            </option>
          ))}
        </select>
      </label>
      {state.error ? <p className="text-sm text-destructive">{state.detail ?? auth("invalidForm")}</p> : null}
      {state.invitePath ? (
        <p className="break-all rounded-md border border-border bg-background p-3 text-sm">
          <span className="mb-1 block font-medium">{t("inviteOnce")}</span>
          {state.invitePath}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="w-fit">
        {t("createInvite")}
      </Button>
    </form>
  );
}
