"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  deleteAutomationRule,
  replyToConversation,
  saveAutomationRule,
  syncInbox,
  toggleAutomationRule,
  updateConversationStatus,
} from "@/lib/inbox/actions";
import { Button } from "@/components/ui/button";

export function SyncButton() {
  const t = useTranslations("Phase2");
  const [state, action, pending] = useActionState(syncInbox, {});
  return (
    <form action={action}>
      <Button type="submit" disabled={pending}>{t("sync")}</Button>
      {state.error ? <p className="mt-2 text-sm text-destructive">{state.error}</p> : null}
      {state.notice ? <p className="mt-2 text-sm">{state.notice}</p> : null}
    </form>
  );
}

export function ConversationStatusForm({
  conversationId,
  status,
}: {
  conversationId: string;
  status: string;
}) {
  const t3 = useTranslations("Phase3.inbox");
  return (
    <form action={updateConversationStatus} className="flex items-center gap-2">
      <input type="hidden" name="conversationId" value={conversationId} />
      <select
        name="status"
        defaultValue={status}
        className="h-8 rounded-md border border-border bg-background px-2 text-xs"
      >
        <option value="open">{t3("statusOpen")}</option>
        <option value="pending">{t3("statusPending")}</option>
        <option value="closed">{t3("statusClosed")}</option>
      </select>
      <Button type="submit" size="sm" variant="outline">{t3("saveStatus")}</Button>
    </form>
  );
}

export function ReplyForm({ conversationId }: { conversationId: string }) {
  const t = useTranslations("Phase2");
  const [state, action, pending] = useActionState(replyToConversation, {});
  return (
    <form action={action} className="mt-3 flex flex-col gap-2">
      <input type="hidden" name="conversationId" value={conversationId} />
      <textarea name="body" required className="min-h-16 rounded-md border border-border bg-background p-2 text-sm" />
      <Button type="submit" size="sm" disabled={pending}>{t("reply")}</Button>
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      {state.notice ? <p className="text-sm">{state.notice}</p> : null}
    </form>
  );
}

export function RuleForm({ accounts }: { accounts: { id: string; name: string }[] }) {
  const t = useTranslations("Phase2");
  const t3 = useTranslations("Phase3.automation");
  const [state, action, pending] = useActionState(saveAutomationRule, {});
  return (
    <form action={action} className="grid gap-3 rounded-xl border border-border bg-card p-5">
      <input name="name" required placeholder={t3("ruleNamePlaceholder")} className="h-10 rounded-md border border-border bg-background px-3 text-sm" />
      <select name="trigger" className="h-10 rounded-md border border-border bg-background px-3 text-sm">
        <option value="keyword_comment">{t3("commentKeyword")}</option>
        <option value="keyword_dm">{t3("dmKeyword")}</option>
      </select>
      <select name="accountId" className="h-10 rounded-md border border-border bg-background px-3 text-sm">
        <option value="">{t3("anyAccount")}</option>
        {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
      </select>
      <input name="keywords" required placeholder="fiyat, bilgi, teklif" className="h-10 rounded-md border border-border bg-background px-3 text-sm" />
      <textarea name="reply" required placeholder={t3("replyPlaceholder")} className="min-h-20 rounded-md border border-border bg-background p-3 text-sm" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="privateReply" /> {t3("privateReplyLabel")}</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="captureLead" /> {t3("captureLeadLabel")}</label>
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      {state.notice ? <p className="text-sm">{state.notice}</p> : null}
      <Button type="submit" disabled={pending}>{t("saveRule")}</Button>
    </form>
  );
}

export function RuleRowActions({ ruleId, enabled }: { ruleId: string; enabled: boolean }) {
  const t = useTranslations("Phase2");
  const t3 = useTranslations("Phase3.automation");
  return (
    <div className="flex gap-2">
      <form action={toggleAutomationRule}>
        <input type="hidden" name="ruleId" value={ruleId} />
        <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
        <Button type="submit" size="sm" variant="outline">
          {enabled ? t3("disable") : t3("enable")}
        </Button>
      </form>
      <form action={deleteAutomationRule}>
        <input type="hidden" name="ruleId" value={ruleId} />
        <Button type="submit" size="sm" variant="ghost">{t("delete")}</Button>
      </form>
    </div>
  );
}
