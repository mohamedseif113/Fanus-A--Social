"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { connectSelectedAccounts, disconnectAccount, updateAccountSlot } from "@/lib/accounts/actions";
import { Button } from "@/components/ui/button";

export function HandoffForm({
  handoffId,
  options,
}: {
  handoffId: string;
  options: { value: string; label: string }[];
}) {
  const t = useTranslations("Phase2");
  const [state, action, pending] = useActionState(connectSelectedAccounts, {});
  return (
    <form action={action} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">{t("chooseAccounts")}</p>
      <input type="hidden" name="handoffId" value={handoffId} />
      {options.map((option) => (
        <label key={option.value} className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="target" value={option.value} />
          {option.label}
        </label>
      ))}
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      {state.notice ? <p className="text-sm text-foreground">{state.notice}</p> : null}
      <Button type="submit" disabled={pending}>{t("saveAccounts")}</Button>
    </form>
  );
}

export function AccountSlotForm({
  accountId,
  maxSlots,
  slotIndex,
  slotLabel,
  brandNotes,
}: {
  accountId: string;
  maxSlots: number;
  slotIndex: number | null;
  slotLabel: string | null;
  brandNotes: string | null;
}) {
  const t = useTranslations("Phase3.accounts");
  const [state, action, pending] = useActionState(updateAccountSlot, {});
  return (
    <form action={action} className="mt-3 grid gap-2 border-t border-border pt-3 sm:grid-cols-4">
      <input type="hidden" name="accountId" value={accountId} />
      <select
        name="slotIndex"
        defaultValue={slotIndex ? String(slotIndex) : ""}
        className="h-9 rounded-md border border-border bg-background px-2 text-sm"
      >
        <option value="">{t("unassignedSlot")}</option>
        {Array.from({ length: maxSlots }, (_, i) => i + 1).map((slot) => (
          <option key={slot} value={String(slot)}>
            {t("slotLabel", { slot })}
          </option>
        ))}
      </select>
      <input
        name="slotLabel"
        defaultValue={slotLabel ?? ""}
        placeholder={t("slotTitlePlaceholder")}
        className="h-9 rounded-md border border-border bg-background px-3 text-sm"
      />
      <input
        name="brandNotes"
        defaultValue={brandNotes ?? ""}
        placeholder={t("slotNotesPlaceholder")}
        className="h-9 rounded-md border border-border bg-background px-3 text-sm"
      />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {t("saveSlot")}
      </Button>
      {state.error ? <p className="text-xs text-destructive sm:col-span-4">{state.error}</p> : null}
      {state.notice ? <p className="text-xs text-muted-foreground sm:col-span-4">{state.notice}</p> : null}
    </form>
  );
}

export function DisconnectButton({ accountId }: { accountId: string }) {
  const t = useTranslations("Phase2");
  const [state, action, pending] = useActionState(disconnectAccount, {});
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(t("confirmDisconnect"))) event.preventDefault();
      }}
    >
      <input type="hidden" name="accountId" value={accountId} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>{t("disconnect")}</Button>
      {state.error ? <p className="mt-2 text-sm text-destructive">{state.error}</p> : null}
    </form>
  );
}
