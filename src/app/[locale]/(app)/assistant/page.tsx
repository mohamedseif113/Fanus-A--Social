import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AssistantPromptForm, StrategyItemCard, StrategyReviewControls } from "@/components/assistant/assistant-forms";
import { PageHeader } from "@/components/layout/page-header";
import { aiPublicStatus } from "@/lib/ai/config";
import { currentMondayIso } from "@/lib/ai/strategy-prompts";
import { utcToZonedInput } from "@/lib/time/zoned";
import { canApprove, canEdit, workspaceContext } from "@/lib/workspace/access";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Modules.assistant" });
  return { title: t("title") };
}

export default async function AssistantPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const heading = await getTranslations("Modules.assistant");
  const t = await getTranslations("Phase2");
  const t3 = await getTranslations("Phase3.assistant");
  const context = await workspaceContext();
  const ai = aiPublicStatus();
  if (!context.ok) return <PageHeader title={heading("title")} description={heading("description")} />;

  const [{ data: org }, { data: accounts }, { data: assets }, { data: strategies }] = await Promise.all([
    context.supabase
      .from("organizations")
      .select("timezone")
      .eq("id", context.session.organizationId)
      .maybeSingle(),
    context.supabase
      .from("social_accounts")
      .select("id, name, provider")
      .eq("organization_id", context.session.organizationId)
      .eq("status", "connected")
      .order("slot_index", { ascending: true, nullsFirst: false }),
    context.supabase
      .from("media_assets")
      .select("id, storage_path, prompt, format")
      .eq("organization_id", context.session.organizationId)
      .order("created_at", { ascending: false })
      .limit(30),
    context.supabase
      .from("marketing_strategies")
      .select("*")
      .eq("organization_id", context.session.organizationId)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const timeZone = org?.timezone || "Europe/Istanbul";
  const latest = strategies?.[0] ?? null;
  const { data: items } = latest
    ? await context.supabase
        .from("strategy_items")
        .select("*")
        .eq("strategy_id", latest.id)
        .order("position", { ascending: true })
    : { data: [] };

  const assetUrlMap = new Map<string, string>();
  await Promise.all(
    (assets ?? []).map(async (asset) => {
      const signed = await context.supabase.storage.from("media").createSignedUrl(asset.storage_path, 60 * 15);
      if (signed.data?.signedUrl) {
        assetUrlMap.set(asset.id, signed.data.signedUrl);
      }
    }),
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={heading("title")} description={heading("description")} />
      {!ai.configured ? (
        <p className="rounded-xl border border-border bg-card p-5 text-sm">
          {t("missing")} {ai.missing.join(", ")}
        </p>
      ) : null}

      {canEdit(context.session.role) ? <AssistantPromptForm defaultWeekStart={currentMondayIso()} /> : null}

      {latest ? (
        <section className="flex flex-col gap-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">
                  {t3("weekLabel", { week: latest.week_start })} · {latest.status}
                </p>
                <h2 className="mt-1 text-base font-semibold">{latest.summary}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{latest.rationale}</p>
              </div>
              {canApprove(context.session.role) && latest.status === "draft" ? (
                <StrategyReviewControls strategyId={latest.id} />
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            {(items ?? []).map((item) => (
              <StrategyItemCard
                key={item.id}
                item={item}
                localWhen={utcToZonedInput(item.scheduled_for, timeZone)}
                accounts={accounts ?? []}
                assets={assets ?? []}
                imageUrl={item.media_asset_id ? (assetUrlMap.get(item.media_asset_id) ?? null) : null}
                canEditItems={canEdit(context.session.role)}
                editable={latest.status === "draft"}
              />
            ))}
          </div>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">{t3("noStrategies")}</p>
      )}
    </div>
  );
}
