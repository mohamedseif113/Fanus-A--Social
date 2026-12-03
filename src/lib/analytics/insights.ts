import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { decryptSecret } from "@/lib/crypto/tokens";
import { graphRequest } from "@/lib/meta/graph";

type InsightMetricItem = { name: string; values?: { value?: number | Record<string, number> }[] };

function readMetricValue(data: InsightMetricItem[] | undefined, name: string): number | null {
  const item = data?.find((entry) => entry.name === name);
  const value = item?.values?.at(-1)?.value;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export async function collectInsightsForOrg(
  admin: SupabaseClient<Database>,
  organizationId?: string,
): Promise<{ accountSnapshotsStored: number; postSnapshotsStored: number; errors: string[] }> {
  let accountQuery = admin
    .from("social_accounts")
    .select("id, organization_id, provider, external_id, name")
    .eq("status", "connected")
    .limit(25);
  if (organizationId) {
    accountQuery = accountQuery.eq("organization_id", organizationId);
  }

  const { data: accounts } = await accountQuery;
  let accountSnapshotsStored = 0;
  let postSnapshotsStored = 0;
  const errors: string[] = [];

  for (const account of accounts ?? []) {
    const { data: secret } = await admin
      .from("social_account_secrets")
      .select("access_token_ciphertext")
      .eq("social_account_id", account.id)
      .maybeSingle();
    if (!secret) continue;

    let token = "";
    try {
      token = decryptSecret(secret.access_token_ciphertext);
    } catch {
      errors.push(`${account.name}: token could not be decrypted.`);
      await admin.from("workspace_notifications").insert({
        organization_id: account.organization_id,
        kind: "account_error",
        title: `Token error for ${account.name}`,
        body: "Stored account token could not be decrypted. Reconnect the account.",
        entity_type: "social_account",
        entity_id: account.id,
      });
      continue;
    }

    // 1. Account-level followers & insights
    let followers: number | null = null;
    if (account.provider === "instagram") {
      const profileRes = await graphRequest<{ followers_count?: number }>(
        `/${account.external_id}?fields=followers_count`,
        token,
      );
      if (profileRes.ok && typeof profileRes.data.followers_count === "number") {
        followers = profileRes.data.followers_count;
      }
    } else {
      const pageRes = await graphRequest<{ followers_count?: number; fan_count?: number }>(
        `/${account.external_id}?fields=followers_count,fan_count`,
        token,
      );
      if (pageRes.ok) {
        followers =
          typeof pageRes.data.followers_count === "number"
            ? pageRes.data.followers_count
            : typeof pageRes.data.fan_count === "number"
              ? pageRes.data.fan_count
              : null;
      }
    }

    const accountMetric =
      account.provider === "instagram"
        ? "reach,impressions,profile_views"
        : "page_impressions,page_post_engagements,page_views_total";
    const accountInsights = await graphRequest<{ data?: InsightMetricItem[] }>(
      `/${account.external_id}/insights?metric=${accountMetric}&period=day`,
      token,
    );

    const reach = accountInsights.ok && account.provider === "instagram" ? readMetricValue(accountInsights.data.data, "reach") : null;
    const impressions = accountInsights.ok
      ? account.provider === "instagram"
        ? readMetricValue(accountInsights.data.data, "impressions")
        : readMetricValue(accountInsights.data.data, "page_impressions")
      : null;
    const views = accountInsights.ok
      ? account.provider === "instagram"
        ? readMetricValue(accountInsights.data.data, "profile_views")
        : readMetricValue(accountInsights.data.data, "page_views_total")
      : null;
    const engagement =
      accountInsights.ok && account.provider === "facebook_page"
        ? readMetricValue(accountInsights.data.data, "page_post_engagements")
        : null;

    if (followers !== null || accountInsights.ok) {
      const { error } = await admin.from("account_metric_snapshots").insert({
        social_account_id: account.id,
        followers,
        reach,
        impressions,
        views,
        engagement,
      });
      if (!error) accountSnapshotsStored += 1;
    } else if (!accountInsights.ok) {
      errors.push(`${account.name}: ${accountInsights.message}`);
    }

    // 2. Post-level insights for published posts
    const { data: publishedPosts } = await admin
      .from("posts")
      .select("id, external_post_id, post_format")
      .eq("social_account_id", account.id)
      .eq("status", "published")
      .not("external_post_id", "is", null)
      .order("published_at", { ascending: false })
      .limit(15);

    for (const post of publishedPosts ?? []) {
      if (!post.external_post_id) continue;
      if (account.provider === "instagram") {
        const mediaRes = await graphRequest<{ like_count?: number; comments_count?: number }>(
          `/${post.external_post_id}?fields=like_count,comments_count`,
          token,
        );
        const metricList =
          post.post_format === "story"
            ? "reach,impressions,replies"
            : post.post_format === "reel"
              ? "reach,plays,likes,comments,shares,saved"
              : "reach,impressions,saved";
        const insightRes = await graphRequest<{ data?: InsightMetricItem[] }>(
          `/${post.external_post_id}/insights?metric=${metricList}`,
          token,
        );

        if (!mediaRes.ok && !insightRes.ok) continue;

        const likes = mediaRes.ok && typeof mediaRes.data.like_count === "number" ? mediaRes.data.like_count : null;
        const comments = mediaRes.ok && typeof mediaRes.data.comments_count === "number" ? mediaRes.data.comments_count : null;
        const pReach = insightRes.ok ? readMetricValue(insightRes.data.data, "reach") : null;
        const pImpressions = insightRes.ok ? readMetricValue(insightRes.data.data, "impressions") : null;
        const pViews = insightRes.ok ? readMetricValue(insightRes.data.data, "plays") : null;
        const saves = insightRes.ok ? readMetricValue(insightRes.data.data, "saved") : null;
        const pEngagement =
          likes !== null || comments !== null || saves !== null
            ? (likes ?? 0) + (comments ?? 0) + (saves ?? 0)
            : null;

        const { error } = await admin.from("post_metric_snapshots").insert({
          post_id: post.id,
          social_account_id: account.id,
          reach: pReach,
          impressions: pImpressions,
          views: pViews,
          engagement: pEngagement,
          likes,
          comments,
          shares: null,
          saves,
          raw: {
            media: mediaRes.ok ? mediaRes.data : null,
            insights: insightRes.ok ? insightRes.data : null,
          } as Record<string, unknown>,
        });
        if (!error) postSnapshotsStored += 1;
      } else {
        const fbPost = await graphRequest<{
          shares?: { count?: number };
          likes?: { summary?: { total_count?: number } };
          comments?: { summary?: { total_count?: number } };
        }>(`/${post.external_post_id}?fields=shares,likes.summary(true),comments.summary(true)`, token);
        const fbInsights = await graphRequest<{ data?: InsightMetricItem[] }>(
          `/${post.external_post_id}/insights?metric=post_impressions,post_impressions_unique,post_engaged_users`,
          token,
        );
        if (!fbPost.ok && !fbInsights.ok) continue;

        const likes = fbPost.ok ? (fbPost.data.likes?.summary?.total_count ?? null) : null;
        const comments = fbPost.ok ? (fbPost.data.comments?.summary?.total_count ?? null) : null;
        const shares = fbPost.ok ? (fbPost.data.shares?.count ?? null) : null;
        const pImpressions = fbInsights.ok ? readMetricValue(fbInsights.data.data, "post_impressions") : null;
        const pReach = fbInsights.ok ? readMetricValue(fbInsights.data.data, "post_impressions_unique") : null;
        const pEngagement = fbInsights.ok ? readMetricValue(fbInsights.data.data, "post_engaged_users") : null;

        const { error } = await admin.from("post_metric_snapshots").insert({
          post_id: post.id,
          social_account_id: account.id,
          reach: pReach,
          impressions: pImpressions,
          views: null,
          engagement: pEngagement,
          likes,
          comments,
          shares,
          saves: null,
          raw: {
            post: fbPost.ok ? fbPost.data : null,
            insights: fbInsights.ok ? fbInsights.data : null,
          } as Record<string, unknown>,
        });
        if (!error) postSnapshotsStored += 1;
      }
    }
  }

  return { accountSnapshotsStored, postSnapshotsStored, errors };
}
