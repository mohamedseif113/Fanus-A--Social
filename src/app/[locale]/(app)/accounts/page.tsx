import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AccountSlotForm, DisconnectButton, HandoffForm } from "@/components/accounts/account-actions";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { decryptSecret } from "@/lib/crypto/tokens";
import { metaPublicStatus } from "@/lib/meta/config";
import { canManage, workspaceContext } from "@/lib/workspace/access";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ handoff?: string; error?: string; stage?: string }> };

const knownOAuthErrors = new Set(["oauth", "meta", "schema", "forbidden", "no_pages"]);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Modules.accounts" });
  return { title: t("title") };
}

export default async function AccountsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("Phase2");
  const t3 = await getTranslations("Phase3.accounts");
  const heading = await getTranslations("Modules.accounts");
  const context = await workspaceContext();
  const meta = metaPublicStatus();
  if (!context.ok) return <PageHeader title={heading("title")} description={heading("description")} />;

  const { data: org } = await context.supabase
    .from("organizations")
    .select("max_social_accounts")
    .eq("id", context.session.organizationId)
    .maybeSingle();
  const maxAccounts = org?.max_social_accounts ?? 3;

  const { data: accounts } = await context.supabase
    .from("social_accounts")
    .select("id, provider, name, username, status, token_expires_at, slot_index, slot_label, brand_notes")
    .eq("organization_id", context.session.organizationId)
    .order("slot_index", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  const connectedCount = (accounts ?? []).filter((account) => account.status === "connected").length;

  let options: { value: string; label: string }[] = [];
  if (query.handoff) {
    const { data: handoff } = await context.supabase
      .from("oauth_handoffs")
      .select("payload_ciphertext, expires_at")
      .eq("id", query.handoff)
      .eq("user_id", context.session.userId)
      .maybeSingle();
    if (handoff && new Date(handoff.expires_at).getTime() > Date.now()) {
      try {
        const payload = JSON.parse(decryptSecret(handoff.payload_ciphertext)) as {
          pages: { id: string; name: string; instagram: { id: string; username: string | null; name: string } | null }[];
        };
        options = payload.pages.flatMap((page) => {
          const rows = [{ value: `page:${page.id}`, label: `Facebook · ${page.name}` }];
          if (page.instagram) rows.push({ value: `ig:${page.instagram.id}`, label: `Instagram · ${page.instagram.username ?? page.instagram.name}` });
          return rows;
        });
      } catch {
        options = [];
      }
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PageHeader title={heading("title")} description={heading("description")} />
        <p className="w-fit rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
          {t3("slotUsage", { count: connectedCount, max: maxAccounts })}
        </p>
      </div>

      {query.error ? (
        <div className="rounded-xl border border-destructive/40 bg-card p-4 text-sm text-destructive">
          {t3(`errors.${knownOAuthErrors.has(query.error) ? query.error : "oauth"}` as "errors.oauth")}
          {query.stage ? ` (${query.stage})` : ""}
        </div>
      ) : null}

      {!meta.configured ? (
        <div className="rounded-xl border border-border bg-card p-5 text-sm">
          <p>{t("missing")}</p>
          <ul className="mt-2 list-disc pl-5">{meta.missing.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
      ) : canManage(context.session.role) ? (
        <Button asChild className="w-fit"><a href={`/api/meta/oauth/start?locale=${locale}`}>{t("connect")}</a></Button>
      ) : null}

      {query.handoff && options.length > 0 ? <HandoffForm handoffId={query.handoff} options={options} /> : null}

      {accounts?.length ? (
        <ul className="flex flex-col gap-3">
          {accounts.map((account) => (
            <li key={account.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">
                    {account.slot_index ? `#${account.slot_index} · ` : ""}
                    {account.name}
                    {account.slot_label ? ` (${account.slot_label})` : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {account.provider === "instagram" ? "Instagram" : "Facebook"} · {account.status}
                    {account.username ? ` · @${account.username}` : ""}
                  </p>
                </div>
                {canManage(context.session.role) && account.status === "connected" ? <DisconnectButton accountId={account.id} /> : null}
              </div>
              {canManage(context.session.role) ? (
                <AccountSlotForm
                  accountId={account.id}
                  maxSlots={maxAccounts}
                  slotIndex={account.slot_index}
                  slotLabel={account.slot_label}
                  brandNotes={account.brand_notes}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t("noAccounts")}</p>
      )}
    </div>
  );
}
