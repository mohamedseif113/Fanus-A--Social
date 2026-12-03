import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { openAiKey } from "@/lib/ai/config";
import { aggregatePeriodReport } from "./metrics";

export async function generatePerformanceReport(input: {
  client: SupabaseClient<Database>;
  organizationId: string;
  periodKind: "weekly" | "monthly";
  userId: string | null;
}): Promise<{ ok: true; reportId: string } | { ok: false; error: string }> {
  const days = input.periodKind === "weekly" ? 7 : 30;
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - days * 86_400_000);
  const periodStart = startDate.toISOString().slice(0, 10);
  const periodEnd = endDate.toISOString().slice(0, 10);
  const startIso = startDate.toISOString();

  const [{ data: accounts }, { data: posts }] = await Promise.all([
    input.client
      .from("social_accounts")
      .select("id, name, provider")
      .eq("organization_id", input.organizationId),
    input.client
      .from("posts")
      .select("id, body, post_format, published_at, social_account_id")
      .eq("organization_id", input.organizationId)
      .eq("status", "published")
      .gte("published_at", startIso)
      .order("published_at", { ascending: false }),
  ]);

  const accountIds = (accounts ?? []).map((a) => a.id);
  const postIds = (posts ?? []).map((p) => p.id);

  const [{ data: accSnaps }, { data: postSnaps }] = await Promise.all([
    accountIds.length
      ? input.client
          .from("account_metric_snapshots")
          .select("social_account_id, captured_at, followers, reach, impressions, views, engagement")
          .in("social_account_id", accountIds)
          .gte("captured_at", startIso)
      : Promise.resolve({ data: [] }),
    postIds.length
      ? input.client
          .from("post_metric_snapshots")
          .select("post_id, social_account_id, captured_at, reach, impressions, views, engagement, likes, comments, shares, saves")
          .in("post_id", postIds)
          .gte("captured_at", startIso)
      : Promise.resolve({ data: [] }),
  ]);

  const aggregated = aggregatePeriodReport({
    periodKind: input.periodKind,
    periodStart,
    periodEnd,
    accounts: accounts ?? [],
    accountSnapshots: accSnaps ?? [],
    posts: posts ?? [],
    postSnapshots: postSnaps ?? [],
  });

  const periodLabel = input.periodKind === "weekly" ? "Haftalık" : "Aylık";
  let summaryText = `${periodLabel} Performans Raporu (${periodStart} – ${periodEnd}): ${aggregated.totals.publishedPosts} gönderi yayınlandı.`;
  if (!aggregated.availability.hasAccountSnapshots && !aggregated.availability.hasPostSnapshots) {
    summaryText += " Bu dönem için Meta içgörü kaydı henüz bulunmuyor; eksik ölçümler sıfır olarak gösterilmedi.";
  } else {
    summaryText += ` Erişim: ${aggregated.totals.reach ?? "Ölçüm yok"}, Gösterim: ${aggregated.totals.impressions ?? "Ölçüm yok"}, Etkileşim: ${aggregated.totals.engagement ?? "Ölçüm yok"}, Takipçi artışı: ${aggregated.totals.followerGrowth ?? "Ölçüm yok"}.`;
  }

  const key = openAiKey();
  if (key) {
    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            {
              role: "system",
              content:
                "Write a concise, factual Turkish performance summary for Fanus Yazılım strictly using the provided JSON metrics. Never invent numbers; state 'ölçüm mevcut değil' for null metrics.",
            },
            { role: "user", content: JSON.stringify(aggregated) },
          ],
        }),
      });
      const aiPayload = (await response.json().catch(() => null)) as {
        choices?: { message?: { content?: string } }[];
      } | null;
      const generated = aiPayload?.choices?.[0]?.message?.content?.trim();
      if (response.ok && generated) {
        summaryText = generated;
      }
    } catch {
      // Keep deterministic summary on transient AI errors
    }
  }

  const { data: inserted, error } = await input.client
    .from("performance_reports")
    .insert({
      organization_id: input.organizationId,
      period_kind: input.periodKind,
      period_start: periodStart,
      period_end: periodEnd,
      metrics: aggregated.totals as unknown as Record<string, unknown>,
      highlights: {
        availability: aggregated.availability,
        accountBreakdown: aggregated.accountBreakdown,
        bestPosts: aggregated.bestPosts,
      } as Record<string, unknown>,
      summary_text: summaryText,
      created_by: input.userId,
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return { ok: false, error: error?.message ?? "Report could not be saved." };
  }

  await input.client.from("activity_events").insert({
    organization_id: input.organizationId,
    actor_id: input.userId,
    action: "report_generated",
    entity_type: "performance_report",
    entity_id: inserted.id,
  });

  return { ok: true, reportId: inserted.id };
}
