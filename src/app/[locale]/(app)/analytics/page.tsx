import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AnalyticsToolbar } from "@/components/analytics/analytics-actions";
import { PageHeader } from "@/components/layout/page-header";
import { aggregatePeriodReport } from "@/lib/analytics/metrics";
import { canEdit, workspaceContext } from "@/lib/workspace/access";

type Props = { params: Promise<{ locale: string }> };

function Metric({ label, value, unavailable }: { label: string; value: number | null; unavailable: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value === null ? unavailable : value}</p>
    </div>
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Modules.analytics" });
  return { title: t("title") };
}

export default async function AnalyticsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const heading = await getTranslations("Modules.analytics");
  const t = await getTranslations("Phase2");
  const t3 = await getTranslations("Phase3.analytics");
  const context = await workspaceContext();
  if (!context.ok) return <PageHeader title={heading("title")} description={heading("description")} />;

  const since30d = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [{ data: accounts }, { data: posts }, { data: reports }] = await Promise.all([
    context.supabase
      .from("social_accounts")
      .select("id, name, provider")
      .eq("organization_id", context.session.organizationId),
    context.supabase
      .from("posts")
      .select("id, body, post_format, published_at, social_account_id")
      .eq("organization_id", context.session.organizationId)
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(40),
    context.supabase
      .from("performance_reports")
      .select("*")
      .eq("organization_id", context.session.organizationId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const accountIds = (accounts ?? []).map((account) => account.id);
  const postIds = (posts ?? []).map((p) => p.id);

  const [{ data: snapshots }, { data: postSnapshots }] = await Promise.all([
    accountIds.length
      ? context.supabase
          .from("account_metric_snapshots")
          .select("social_account_id, captured_at, followers, reach, impressions, views, engagement")
          .in("social_account_id", accountIds)
          .gte("captured_at", since30d)
          .order("captured_at", { ascending: false })
          .limit(120)
      : Promise.resolve({ data: [] }),
    postIds.length
      ? context.supabase
          .from("post_metric_snapshots")
          .select("post_id, social_account_id, captured_at, reach, impressions, views, engagement, likes, comments, shares, saves")
          .in("post_id", postIds)
          .order("captured_at", { ascending: false })
          .limit(120)
      : Promise.resolve({ data: [] }),
  ]);

  const summary = aggregatePeriodReport({
    periodKind: "monthly",
    periodStart: since30d.slice(0, 10),
    periodEnd: new Date().toISOString().slice(0, 10),
    accounts: accounts ?? [],
    accountSnapshots: snapshots ?? [],
    posts: posts ?? [],
    postSnapshots: postSnapshots ?? [],
  });

  const unavailable = t("unavailable");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={heading("title")} description={heading("description")} />
      {canEdit(context.session.role) ? <AnalyticsToolbar /> : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">{t3("overview30d")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Metric label={t3("followers")} value={summary.totals.followers} unavailable={unavailable} />
          <Metric label={t3("followerGrowth")} value={summary.totals.followerGrowth} unavailable={unavailable} />
          <Metric label={t3("reach")} value={summary.totals.reach} unavailable={unavailable} />
          <Metric label={t3("impressions")} value={summary.totals.impressions} unavailable={unavailable} />
          <Metric label={t3("views")} value={summary.totals.views} unavailable={unavailable} />
          <Metric label={t3("engagement")} value={summary.totals.engagement} unavailable={unavailable} />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">{t3("accountBreakdown")}</h2>
        {summary.accountBreakdown.length ? (
          <div className="grid gap-4 md:grid-cols-3">
            {summary.accountBreakdown.map((acc) => (
              <article key={acc.accountId} className="rounded-xl border border-border bg-card p-4 text-sm">
                <p className="font-semibold">{acc.accountName}</p>
                <p className="text-xs text-muted-foreground">
                  {acc.provider} · {acc.snapshotCount} {t3("snapshotsLabel")}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div><dt className="text-muted-foreground">{t3("followers")}</dt><dd className="font-medium">{acc.followers ?? unavailable}</dd></div>
                  <div><dt className="text-muted-foreground">{t3("followerGrowth")}</dt><dd className="font-medium">{acc.followerGrowth ?? unavailable}</dd></div>
                  <div><dt className="text-muted-foreground">{t3("reach")}</dt><dd className="font-medium">{acc.reach ?? unavailable}</dd></div>
                  <div><dt className="text-muted-foreground">{t3("impressions")}</dt><dd className="font-medium">{acc.impressions ?? unavailable}</dd></div>
                  <div><dt className="text-muted-foreground">{t3("views")}</dt><dd className="font-medium">{acc.views ?? unavailable}</dd></div>
                  <div><dt className="text-muted-foreground">{t3("engagement")}</dt><dd className="font-medium">{acc.engagement ?? unavailable}</dd></div>
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t("emptyMetric")}</p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">{t3("bestPosts")}</h2>
        {summary.bestPosts.length ? (
          <ul className="flex flex-col gap-2">
            {summary.bestPosts.map((post) => (
              <li key={post.postId} className="rounded-xl border border-border bg-card p-4 text-sm">
                <p className="font-medium">{post.accountName ?? "—"} · {post.format}</p>
                <p className="mt-1 text-muted-foreground">{post.excerpt}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {t3("reach")}: {post.reach ?? unavailable} · {t3("impressions")}: {post.impressions ?? unavailable} · {t3("views")}: {post.views ?? unavailable} · {t3("engagement")}: {post.engagement ?? unavailable}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t("emptyMetric")}</p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">{t3("reports")}</h2>
        {reports?.length ? (
          <ul className="flex flex-col gap-3">
            {reports.map((report) => (
              <li key={report.id} className="rounded-xl border border-border bg-card p-4 text-sm">
                <p className="text-xs font-medium text-muted-foreground uppercase">
                  {report.period_kind} · {report.period_start} → {report.period_end}
                </p>
                <p className="mt-2 whitespace-pre-wrap">{report.summary_text}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t3("noReports")}</p>
        )}
      </section>
    </div>
  );
}
