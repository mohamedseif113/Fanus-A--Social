import assert from "node:assert/strict";
import test from "node:test";
import { aggregatePeriodReport, computeFollowerGrowth } from "../src/lib/analytics/metrics.ts";

test("never replaces missing metrics with fabricated zeros", () => {
  const report = aggregatePeriodReport({
    periodKind: "weekly",
    periodStart: "2026-11-26",
    periodEnd: "2026-12-03",
    accounts: [{ id: "a1", name: "Fanus IG", provider: "instagram" }],
    accountSnapshots: [
      {
        social_account_id: "a1",
        captured_at: "2026-12-01T10:00:00Z",
        followers: 1200,
        reach: 450,
        impressions: null,
        views: null,
        engagement: null,
      },
    ],
    posts: [],
    postSnapshots: [],
  });

  assert.equal(report.totals.followers, 1200);
  assert.equal(report.totals.followerGrowth, null);
  assert.equal(report.totals.reach, 450);
  assert.equal(report.totals.impressions, null);
  assert.equal(report.totals.views, null);
  assert.equal(report.totals.engagement, null);
  assert.equal(report.availability.hasImpressions, false);
  assert.equal(report.availability.hasFollowerGrowth, false);
  assert.equal(report.availability.hasReach, true);
});

test("computes follower growth and ranks top posts when multiple snapshots exist", () => {
  const growth = computeFollowerGrowth([
    { captured_at: "2026-11-26T00:00:00Z", followers: 1000 },
    { captured_at: "2026-12-03T00:00:00Z", followers: 1085 },
  ]);
  assert.equal(growth, 85);

  const report = aggregatePeriodReport({
    periodKind: "monthly",
    periodStart: "2026-11-03",
    periodEnd: "2026-12-03",
    accounts: [{ id: "a1", name: "Fanus IG", provider: "instagram" }],
    accountSnapshots: [],
    posts: [
      { id: "p1", body: "Low post", post_format: "feed", published_at: "2026-12-01T10:00:00Z", social_account_id: "a1" },
      { id: "p2", body: "Top post", post_format: "story", published_at: "2026-12-02T10:00:00Z", social_account_id: "a1" },
    ],
    postSnapshots: [
      { post_id: "p1", social_account_id: "a1", captured_at: "2026-12-02T00:00:00Z", reach: 100, impressions: 120, views: null, engagement: 10, likes: 8, comments: 2, shares: null, saves: null },
      { post_id: "p2", social_account_id: "a1", captured_at: "2026-12-03T00:00:00Z", reach: 900, impressions: 1100, views: 750, engagement: 85, likes: 70, comments: 5, shares: null, saves: 10 },
    ],
  });

  assert.equal(report.bestPosts[0]?.postId, "p2");
  assert.equal(report.totals.views, 750);
  assert.equal(report.totals.engagement, 95);
});
