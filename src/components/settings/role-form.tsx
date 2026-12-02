"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { updateMemberRole, type AuthActionState } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import type { AppRole } from "@/types/database";

const initialState: AuthActionState = {};

export function RoleForm({
  locale,
  memberId,
  currentRole,
  roles,
}: {
  locale: string;
  memberId: string;
  currentRole: AppRole;
  roles: AppRole[];
}) {
  const t = useTranslations("Settings");
  const [state, action, pending] = useActionState(updateMemberRole, initialState);

  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="memberId" value={memberId} />
      <select
        name="role"
        defaultValue={currentRole}
        className="h-8 rounded-md border border-border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {roles.map((role) => (
          <option key={role} value={role}>
            {t(`roles.${role}`)}
          </option>
        ))}
      </select>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {t("saveRole")}
      </Button>
      {state.detail ? <span className="text-xs text-destructive">{state.detail}</span> : null}
    </form>
  );
}
