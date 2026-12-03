import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { RuleForm, RuleRowActions } from "@/components/inbox/inbox-forms";
import { PageHeader } from "@/components/layout/page-header";
import { canManage, workspaceContext } from "@/lib/workspace/access";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Modules.automation" });
  return { title: t("title") };
}

export default async function AutomationPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const heading = await getTranslations("Modules.automation");
  const t = await getTranslations("Phase2");
  const t3 = await getTranslations("Phase3.automation");
  const context = await workspaceContext();
  if (!context.ok) return <PageHeader title={heading("title")} description={heading("description")} />;

  const [{ data: rules }, { data: accounts }, { data: leads }, { data: executions }] = await Promise.all([
    context.supabase
      .from("automation_rules")
      .select("id, name, enabled, trigger_kind, keywords, reply_text, send_private_reply")
      .eq("organization_id", context.session.organizationId)
      .order("created_at", { ascending: false }),
    context.supabase
      .from("social_accounts")
      .select("id, name")
      .eq("organization_id", context.session.organizationId)
      .eq("status", "connected"),
    context.supabase
      .from("leads")
      .select("id, name, source, note, created_at")
      .eq("organization_id", context.session.organizationId)
      .order("created_at", { ascending: false })
      .limit(20),
    context.supabase
      .from("automation_executions")
      .select("id, rule_id, source_external_id, status, error, created_at")
      .eq("organization_id", context.session.organizationId)
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  const manageable = canManage(context.session.role);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={heading("title")} description={heading("description")} />
      {manageable ? <RuleForm accounts={accounts ?? []} /> : null}
      {rules?.length ? (
        <ul className="flex flex-col gap-3">
          {rules.map((rule) => (
            <li key={rule.id} className="rounded-xl border border-border bg-card p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{rule.name}</p>
                  <p className="text-muted-foreground">
                    {rule.trigger_kind} · {rule.keywords.join(", ")} · {rule.enabled ? t3("enabled") : t3("disabled")}
                  </p>
                </div>
                {manageable ? <RuleRowActions ruleId={rule.id} enabled={rule.enabled} /> : null}
              </div>
              <p className="mt-2">{rule.reply_text}</p>
              {rule.send_private_reply ? <p className="mt-1 text-muted-foreground">{t3("privateReplyNote")}</p> : null}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground">{t("noRules")}</p>}

      {leads?.length ? (
        <section className="rounded-xl border border-border bg-card p-4 text-sm">
          <h2 className="mb-2 font-semibold">{t3("leadsTitle")}</h2>
          <ul className="divide-y divide-border">
            {leads.map((lead) => (
              <li key={lead.id} className="py-2">
                <span className="font-medium">{lead.name || "Lead"}</span> · {lead.source}
                {lead.note ? <p className="text-xs text-muted-foreground">{lead.note}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {executions?.length ? (
        <section className="rounded-xl border border-border bg-card p-4 text-sm">
          <h2 className="mb-2 font-semibold">{t3("executionsTitle")}</h2>
          <ul className="divide-y divide-border text-xs">
            {executions.map((exec) => (
              <li key={exec.id} className="py-2">
                <span className="font-medium">{exec.status}</span> · {exec.source_external_id}
                {exec.error ? ` · ${exec.error}` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
