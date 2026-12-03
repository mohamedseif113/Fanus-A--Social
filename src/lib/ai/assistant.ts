import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BrandProfile, Database, PostFormat } from "@/types/database";
import { openAiKey } from "./config";
import {
  addDaysToIsoDate,
  buildStrategyPrompt,
  currentMondayIso,
  strategyResponseSchema,
  type PerformanceContext,
} from "./strategy-prompts";
import { zonedLocalToUtc } from "@/lib/time/zoned";

export async function gatherPerformanceContext(
  client: SupabaseClient<Database>,
  organizationId: string,
): Promise<PerformanceContext> {
  const [{ count: publishedPostCount }, { data: accounts }, { data: posts }] = await Promise.all([
    client
      .from("posts")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("status", "published"),
    client
      .from("social_accounts")
      .select("id, name, provider")
      .eq("organization_id", organizationId)
      .eq("status", "connected"),
    client
      .from("posts")
      .select("id, body, social_account_id")
      .eq("organization_id", organizationId)
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(20),
  ]);

  const accountIds = (accounts ?? []).map((a) => a.id);
  const { data: accSnapshots } = accountIds.length
    ? await client
        .from("account_metric_snapshots")
        .select("social_account_id, captured_at, followers, reach, impressions, engagement")
        .in("social_account_id", accountIds)
        .order("captured_at", { ascending: false })
        .limit(60)
    : { data: [] };

  const postIds = (posts ?? []).map((p) => p.id);
  const { data: postSnapshots } = postIds.length
    ? await client
        .from("post_metric_snapshots")
        .select("post_id, social_account_id, reach, engagement, likes, comments, captured_at")
        .in("post_id", postIds)
        .order("captured_at", { ascending: false })
        .limit(60)
    : { data: [] };

  const latestAccMap = new Map<string, NonNullable<typeof accSnapshots>[number]>();
  for (const snap of accSnapshots ?? []) {
    if (!latestAccMap.has(snap.social_account_id)) {
      latestAccMap.set(snap.social_account_id, snap);
    }
  }

  const latestPostMap = new Map<string, NonNullable<typeof postSnapshots>[number]>();
  for (const snap of postSnapshots ?? []) {
    if (!latestPostMap.has(snap.post_id)) {
      latestPostMap.set(snap.post_id, snap);
    }
  }

  const accountSummaries = (accounts ?? []).map((acc) => {
    const snap = latestAccMap.get(acc.id);
    return {
      accountName: acc.name,
      provider: acc.provider,
      followers: snap?.followers ?? null,
      reach: snap?.reach ?? null,
      impressions: snap?.impressions ?? null,
      engagement: snap?.engagement ?? null,
    };
  });

  const topPosts = (posts ?? [])
    .map((post) => {
      const snap = latestPostMap.get(post.id);
      const acc = (accounts ?? []).find((a) => a.id === post.social_account_id);
      return {
        excerpt: post.body.trim().slice(0, 120),
        platform: acc?.provider ?? "unknown",
        reach: snap?.reach ?? null,
        engagement: snap?.engagement ?? null,
        likes: snap?.likes ?? null,
        comments: snap?.comments ?? null,
        score: (snap?.engagement ?? 0) * 3 + (snap?.reach ?? 0),
      };
    })
    .filter((item) => item.reach !== null || item.engagement !== null || item.likes !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ score: _score, ...rest }) => rest);

  return {
    hasInsightSnapshots: latestAccMap.size > 0 || latestPostMap.size > 0,
    publishedPostCount: publishedPostCount ?? 0,
    accountSummaries,
    topPosts,
  };
}

export async function generateWeeklyStrategyForOrg(input: {
  client: SupabaseClient<Database>;
  organizationId: string;
  userId: string | null;
  prompt: string;
  weekStart?: string;
}): Promise<{ ok: true; strategyId: string } | { ok: false; error: string }> {
  const key = openAiKey();
  if (!key) {
    return { ok: false, error: "OPENAI_API_KEY is not configured." };
  }

  if (input.userId) {
    const since = new Date(Date.now() - 60_000).toISOString();
    const { count } = await input.client
      .from("ai_generations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", input.userId)
      .gte("created_at", since);
    if ((count ?? 0) >= 8) {
      return { ok: false, error: "Too many AI requests. Wait a minute and try again." };
    }
  }

  const [{ data: org }, { data: accounts }, performance] = await Promise.all([
    input.client
      .from("organizations")
      .select("name, timezone, brand_profile")
      .eq("id", input.organizationId)
      .single(),
    input.client
      .from("social_accounts")
      .select("id, name, provider, slot_label, brand_notes")
      .eq("organization_id", input.organizationId)
      .eq("status", "connected")
      .order("slot_index", { ascending: true, nullsFirst: false }),
    gatherPerformanceContext(input.client, input.organizationId),
  ]);

  const timezone = org?.timezone || "Europe/Istanbul";
  const weekStart = input.weekStart || currentMondayIso();
  const brandProfile = ((org?.brand_profile ?? {}) as BrandProfile) || {};
  if (!brandProfile.companyName && org?.name) {
    brandProfile.companyName = org.name;
  }

  const promptText = buildStrategyPrompt({
    userPrompt: input.prompt,
    weekStart,
    timezone,
    brandProfile,
    accounts: (accounts ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      provider: a.provider,
      slotLabel: a.slot_label,
      brandNotes: a.brand_notes,
    })),
    performance,
  });

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Return only valid JSON matching the requested strategy schema." },
        { role: "user", content: promptText },
      ],
    }),
  });

  const payload = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    choices?: { message?: { content?: string } }[];
  } | null;

  if (!response.ok || !payload?.choices?.[0]?.message?.content) {
    await input.client.from("ai_generations").insert({
      organization_id: input.organizationId,
      user_id: input.userId,
      kind: "weekly_strategy",
      model: "gpt-4o-mini",
      status: "failed",
      error: payload?.error?.message ?? `OpenAI request failed (${response.status}).`,
    });
    return { ok: false, error: payload?.error?.message ?? "The AI provider rejected the strategy request." };
  }

  let parsedJson: unknown = null;
  try {
    parsedJson = JSON.parse(payload.choices[0].message.content);
  } catch {
    await input.client.from("ai_generations").insert({
      organization_id: input.organizationId,
      user_id: input.userId,
      kind: "weekly_strategy",
      model: "gpt-4o-mini",
      status: "failed",
      error: "Provider returned invalid JSON.",
    });
    return { ok: false, error: "The provider returned invalid strategy JSON." };
  }

  const parsed = strategyResponseSchema.safeParse(parsedJson);
  await input.client.from("ai_generations").insert({
    organization_id: input.organizationId,
    user_id: input.userId,
    kind: "weekly_strategy",
    model: "gpt-4o-mini",
    status: parsed.success ? "succeeded" : "failed",
    error: parsed.success ? null : "Strategy JSON failed schema validation.",
    input_tokens: payload.usage?.prompt_tokens ?? null,
    output_tokens: payload.usage?.completion_tokens ?? null,
  });

  if (!parsed.success) {
    return { ok: false, error: "The provider response did not match the strategy schema." };
  }

  const { data: strategy, error: strategyError } = await input.client
    .from("marketing_strategies")
    .insert({
      organization_id: input.organizationId,
      week_start: weekStart,
      prompt: input.prompt,
      status: "draft",
      summary: parsed.data.summary,
      rationale: parsed.data.rationale,
      performance_context: performance as unknown as Record<string, unknown>,
      model: "gpt-4o-mini",
      created_by: input.userId,
    })
    .select("id")
    .single();

  if (strategyError || !strategy) {
    return { ok: false, error: strategyError?.message ?? "Strategy could not be saved." };
  }

  const connectedList = accounts ?? [];
  const rows = parsed.data.items.map((item, idx) => {
    const matchedAccount =
      connectedList.find((acc) => acc.id === item.accountId) ??
      connectedList.find((acc) => acc.provider === item.platform) ??
      connectedList[0] ??
      null;
    const platform = matchedAccount?.provider ?? item.platform;
    const format: PostFormat = platform === "facebook_page" && item.format === "story" ? "feed" : item.format;
    const targetDate = addDaysToIsoDate(weekStart, item.dayOfWeek - 1);
    const scheduledFor =
      zonedLocalToUtc(`${targetDate}T${item.localTime}`, timezone) ?? `${targetDate}T09:00:00.000Z`;

    return {
      strategy_id: strategy.id,
      organization_id: input.organizationId,
      social_account_id: matchedAccount?.id ?? null,
      day_of_week: item.dayOfWeek,
      scheduled_for: scheduledFor,
      platform,
      format,
      topic: item.topic,
      caption: item.caption,
      hashtags: item.hashtags.map((h) => h.replace(/^#/, "")),
      creative_brief: item.creativeBrief,
      image_prompt: item.imagePrompt,
      status: "proposed" as const,
      position: idx,
    };
  });

  const { error: itemsError } = await input.client.from("strategy_items").insert(rows);
  if (itemsError) {
    return { ok: false, error: itemsError.message };
  }

  await input.client.from("activity_events").insert({
    organization_id: input.organizationId,
    actor_id: input.userId,
    action: "strategy_generated",
    entity_type: "marketing_strategy",
    entity_id: strategy.id,
  });

  return { ok: true, strategyId: strategy.id };
}
