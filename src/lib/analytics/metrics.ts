export type AccountSnapshotRow = {
  social_account_id: string;
  captured_at: string;
  followers: number | null;
  reach: number | null;
  impressions: number | null;
  views: number | null;
  engagement: number | null;
};

export type PostSnapshotRow = {
  post_id: string;
  social_account_id: string;
  captured_at: string;
  reach: number | null;
  impressions: number | null;
  views: number | null;
  engagement: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
};

export type ReportAccountRow = {
  id: string;
  name: string;
  provider: string;
};

export type ReportPostRow = {
  id: string;
  body: string;
  post_format: string;
  published_at: string | null;
  social_account_id: string | null;
};

function sumAvailable(values: (number | null | undefined)[]): number | null {
  const present = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (present.length === 0) return null;
  return present.reduce((acc, v) => acc + v, 0);
}

export function computeFollowerGrowth(snapshots: { captured_at: string; followers: number | null }[]): number | null {
  const ordered = snapshots
    .filter((s): s is { captured_at: string; followers: number } => typeof s.followers === "number")
    .sort((a, b) => a.captured_at.localeCompare(b.captured_at));
  if (ordered.length < 2) return null;
  return ordered[ordered.length - 1].followers - ordered[0].followers;
}

export function aggregatePeriodReport(input: {
  periodKind: "weekly" | "monthly";
  periodStart: string;
  periodEnd: string;
  accounts: ReportAccountRow[];
  accountSnapshots: AccountSnapshotRow[];
  posts: ReportPostRow[];
  postSnapshots: PostSnapshotRow[];
}) {
  const accountBreakdown = input.accounts.map((acc) => {
    const snaps = input.accountSnapshots
      .filter((s) => s.social_account_id === acc.id)
      .sort((a, b) => a.captured_at.localeCompare(b.captured_at));
    const latest = snaps.at(-1);
    return {
      accountId: acc.id,
      accountName: acc.name,
      provider: acc.provider,
      snapshotCount: snaps.length,
      followers: latest?.followers ?? null,
      followerGrowth: computeFollowerGrowth(snaps),
      reach: sumAvailable(snaps.map((s) => s.reach)),
      impressions: sumAvailable(snaps.map((s) => s.impressions)),
      views: sumAvailable(snaps.map((s) => s.views)),
      engagement: sumAvailable(snaps.map((s) => s.engagement)),
    };
  });

  const latestPostSnap = new Map<string, PostSnapshotRow>();
  for (const snap of [...input.postSnapshots].sort((a, b) => a.captured_at.localeCompare(b.captured_at))) {
    latestPostSnap.set(snap.post_id, snap);
  }

  const bestPosts = input.posts
    .map((post) => {
      const snap = latestPostSnap.get(post.id);
      const account = input.accounts.find((a) => a.id === post.social_account_id);
      return {
        postId: post.id,
        accountName: account?.name ?? null,
        provider: account?.provider ?? null,
        format: post.post_format,
        publishedAt: post.published_at,
        excerpt: post.body.trim().slice(0, 140),
        reach: snap?.reach ?? null,
        impressions: snap?.impressions ?? null,
        views: snap?.views ?? null,
        engagement: snap?.engagement ?? null,
        likes: snap?.likes ?? null,
        comments: snap?.comments ?? null,
        shares: snap?.shares ?? null,
        saves: snap?.saves ?? null,
      };
    })
    .sort((a, b) => {
      const scoreA = (a.engagement ?? 0) * 3 + (a.reach ?? 0) + (a.views ?? 0);
      const scoreB = (b.engagement ?? 0) * 3 + (b.reach ?? 0) + (b.views ?? 0);
      return scoreB - scoreA;
    })
    .slice(0, 5);

  const totals = {
    publishedPosts: input.posts.length,
    followers: sumAvailable(accountBreakdown.map((a) => a.followers)),
    followerGrowth: sumAvailable(accountBreakdown.map((a) => a.followerGrowth)),
    reach: sumAvailable(accountBreakdown.map((a) => a.reach)) ?? sumAvailable(bestPosts.map((p) => p.reach)),
    impressions: sumAvailable(accountBreakdown.map((a) => a.impressions)) ?? sumAvailable(bestPosts.map((p) => p.impressions)),
    views: sumAvailable(accountBreakdown.map((a) => a.views)) ?? sumAvailable(bestPosts.map((p) => p.views)),
    engagement: sumAvailable(accountBreakdown.map((a) => a.engagement)) ?? sumAvailable(bestPosts.map((p) => p.engagement)),
  };

  const availability = {
    hasAccountSnapshots: input.accountSnapshots.length > 0,
    hasPostSnapshots: input.postSnapshots.length > 0,
    hasFollowers: totals.followers !== null,
    hasFollowerGrowth: totals.followerGrowth !== null,
    hasReach: totals.reach !== null,
    hasImpressions: totals.impressions !== null,
    hasViews: totals.views !== null,
    hasEngagement: totals.engagement !== null,
  };

  return {
    periodKind: input.periodKind,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    totals,
    availability,
    accountBreakdown,
    bestPosts,
  };
}
