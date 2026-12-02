import { getLocale, getTranslations } from "next-intl/server";
import type { DashboardSnapshot } from "@/lib/dashboard/types";
import { PageHeader } from "@/components/layout/page-header";
import { ActivityList } from "./activity-list";
import { MetricCard } from "./metric-card";
import { Panel } from "./panel";
import { UpcomingList } from "./upcoming-list";

export async function DashboardView({ snapshot }: { snapshot: DashboardSnapshot }) {
  const t = await getTranslations("Dashboard");
  const locale = await getLocale();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <PageHeader
          title={t("title")}
          description={snapshot.source === "database" ? t("connectedDescription") : t("description")}
        />
        <p className="w-fit rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
          {t("workspaceStatus")}
        </p>
      </div>

      <p className="max-w-3xl text-sm leading-6 text-muted-foreground">
        {snapshot.source === "database" ? t("connectedNote") : t("sourceNote")}
      </p>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title={t("metrics.accounts.title")}
          description={t("metrics.accounts.description")}
          state={snapshot.accounts}
          locale={locale}
          emptyLabel={t("emptyValue")}
          unavailableLabel={t("unavailableValue")}
        />
        <MetricCard
          title={t("metrics.posts.title")}
          description={t("metrics.posts.description")}
          state={snapshot.totalPosts}
          locale={locale}
          emptyLabel={t("emptyValue")}
          unavailableLabel={t("unavailableValue")}
        />
        <MetricCard
          title={t("metrics.scheduled.title")}
          description={t("metrics.scheduled.description")}
          state={snapshot.scheduledPosts}
          locale={locale}
          emptyLabel={t("emptyValue")}
          unavailableLabel={t("unavailableValue")}
        />
        <MetricCard
          title={t("metrics.engagement.title")}
          description={t("metrics.engagement.description")}
          state={snapshot.engagement}
          locale={locale}
          emptyLabel={t("emptyValue")}
          unavailableLabel={t("unavailableValue")}
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Panel title={t("activity.title")} description={t("activity.description")}>
          <ActivityList
            items={snapshot.recentActivity}
            locale={locale}
            emptyTitle={t("activity.emptyTitle")}
            emptyDescription={t("activity.emptyDescription")}
          />
        </Panel>
        <Panel title={t("upcoming.title")} description={t("upcoming.description")}>
          <UpcomingList
            items={snapshot.upcomingPosts}
            locale={locale}
            emptyTitle={t("upcoming.emptyTitle")}
            emptyDescription={t("upcoming.emptyDescription")}
            statusLabels={{
              scheduled: t("status.scheduled"),
              pending_approval: t("status.pending_approval"),
              approved: t("status.approved"),
            }}
          />
        </Panel>
      </section>
    </div>
  );
}
