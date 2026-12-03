import { getTranslations } from "next-intl/server";
import { getAppSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { DashboardSnapshot, UpcomingPostStatus } from "./types";

const unconfiguredSnapshot: DashboardSnapshot = {
  source: "unconfigured",
  accounts: { status: "empty" },
  totalPosts: { status: "empty" },
  scheduledPosts: { status: "empty" },
  engagement: { status: "unavailable" },
  recentActivity: [],
  upcomingPosts: [],
};

const upcomingStatuses = ["scheduled", "pending_approval", "approved"] as const;

function isUpcomingStatus(status: string): status is UpcomingPostStatus {
  return upcomingStatuses.some((value) => value === status);
}

export async function getDashboardSnapshot(): Promise<DashboardSnapshot> {
  const session = await getAppSession();
  if (session.status !== "ready") {
    return unconfiguredSnapshot;
  }

  const supabase = await createClient();
  if (!supabase) {
    return unconfiguredSnapshot;
  }

  const [accounts, published, scheduled, metrics, activity, upcoming] = await Promise.all([
    supabase.from("social_accounts").select("id", { count: "exact", head: true }).eq("status", "connected"),
    supabase.from("posts").select("id", { count: "exact", head: true }).eq("status", "published"),
    supabase.from("posts").select("id", { count: "exact", head: true }).eq("status", "scheduled"),
    supabase
      .from("account_metric_snapshots")
      .select("social_account_id, captured_at, engagement")
      .order("captured_at", { ascending: false })
      .limit(100),
    supabase
      .from("activity_events")
      .select("id, action, created_at")
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("posts")
      .select("id, body, status, scheduled_at, social_account_id")
      .in("status", [...upcomingStatuses])
      .not("scheduled_at", "is", null)
      .order("scheduled_at", { ascending: true })
      .limit(8),
  ]);

  const failed = [accounts.error, published.error, scheduled.error, metrics.error, activity.error, upcoming.error].find(
    (error) => error,
  );
  if (failed) {
    throw new Error("Dashboard data could not be read.");
  }

  const t = await getTranslations("Dashboard.activityActions");
  const unassigned = t("unassigned");
  const accountIds = [
    ...new Set(
      (upcoming.data ?? [])
        .map((post) => post.social_account_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const accountNames = new Map<string, string>();
  if (accountIds.length > 0) {
    const { data: accountRows, error } = await supabase
      .from("social_accounts")
      .select("id, name")
      .in("id", accountIds);
    if (error) {
      throw new Error("Dashboard data could not be read.");
    }
    accountRows?.forEach((row) => accountNames.set(row.id, row.name));
  }

  const latestEngagement = new Map<string, number>();
  for (const row of metrics.data ?? []) {
    if (!latestEngagement.has(row.social_account_id) && row.engagement !== null) {
      latestEngagement.set(row.social_account_id, row.engagement);
    }
  }
  const engagementTotal = [...latestEngagement.values()].reduce((sum, value) => sum + value, 0);

  return {
    source: "database",
    accounts: { status: "ready", value: accounts.count ?? 0 },
    totalPosts: { status: "ready", value: published.count ?? 0 },
    scheduledPosts: { status: "ready", value: scheduled.count ?? 0 },
    engagement:
      latestEngagement.size === 0
        ? { status: "unavailable" }
        : { status: "ready", value: engagementTotal },
    recentActivity: (activity.data ?? []).map((event) => ({
      id: event.id,
      occurredAt: event.created_at,
      summary: [
        "workspace_created",
        "member_joined",
        "accounts_connected",
        "account_disconnected",
        "strategy_generated",
        "strategy_approved",
        "post_published",
        "publish_failed",
        "report_generated",
      ].includes(event.action)
        ? t(event.action)
        : event.action,
    })),
    upcomingPosts: (upcoming.data ?? []).flatMap((post) => {
      if (!post.scheduled_at || !isUpcomingStatus(post.status)) {
        return [];
      }
      const excerpt = post.body.trim();
      return [
        {
          id: post.id,
          scheduledAt: post.scheduled_at,
          accountLabel: post.social_account_id
            ? (accountNames.get(post.social_account_id) ?? unassigned)
            : unassigned,
          excerpt: excerpt || t("untitled"),
          status: post.status,
        },
      ];
    }),
  };
}
