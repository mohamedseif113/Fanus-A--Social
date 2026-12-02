export type UpcomingPostStatus = "scheduled" | "pending_approval" | "approved";

export type MetricState =
  | { status: "empty" }
  | { status: "unavailable" }
  | { status: "ready"; value: number };

export type ActivityItem = {
  id: string;
  occurredAt: string;
  summary: string;
};

export type UpcomingPost = {
  id: string;
  scheduledAt: string;
  accountLabel: string;
  excerpt: string;
  status: UpcomingPostStatus;
};

/**
 * Dashboard read model.
 * `unconfigured` means Supabase is not connected.
 * `database` means the values were read from the signed-in workspace.
 */
export type DashboardSnapshot = {
  source: "unconfigured" | "database";
  accounts: MetricState;
  totalPosts: MetricState;
  scheduledPosts: MetricState;
  engagement: MetricState;
  recentActivity: ActivityItem[];
  upcomingPosts: UpcomingPost[];
};
