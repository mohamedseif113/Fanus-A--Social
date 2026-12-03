import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/layout/page-header";
import { RetryButton, RunDueJobsButton } from "@/components/publishing/retry-button";
import { Button } from "@/components/ui/button";
import { markNotificationRead } from "@/lib/publishing/actions";
import { canEdit, canManage, workspaceContext } from "@/lib/workspace/access";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Modules.publishing" });
  return { title: t("title") };
}

export default async function PublishingPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const heading = await getTranslations("Modules.publishing");
  const t = await getTranslations("Phase2");
  const t3 = await getTranslations("Phase3.publishing");
  const context = await workspaceContext();
  if (!context.ok) return <PageHeader title={heading("title")} description={heading("description")} />;

  const [{ data: posts }, { data: notifications }] = await Promise.all([
    context.supabase
      .from("posts")
      .select("id, body, status, post_format, external_post_id, failure_reason, scheduled_at")
      .eq("organization_id", context.session.organizationId)
      .order("created_at", { ascending: false })
      .limit(40),
    context.supabase
      .from("workspace_notifications")
      .select("id, kind, title, body, created_at")
      .eq("organization_id", context.session.organizationId)
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const ids = (posts ?? []).map((post) => post.id);
  const { data: jobs } = ids.length
    ? await context.supabase
        .from("publish_jobs")
        .select("id, post_id, status, attempt_count, last_error")
        .in("post_id", ids)
    : { data: [] };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PageHeader title={heading("title")} description={heading("description")} />
        {canManage(context.session.role) ? <RunDueJobsButton /> : null}
      </div>

      {notifications?.length ? (
        <section className="flex flex-col gap-2 rounded-xl border border-destructive/40 bg-card p-4">
          <h2 className="text-sm font-semibold">{t3("notifications")}</h2>
          {notifications.map((note) => (
            <div key={note.id} className="flex flex-col gap-2 border-t border-border pt-2 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-destructive">{note.title}</p>
                <p className="text-xs text-muted-foreground">{note.body}</p>
              </div>
              <form action={markNotificationRead}>
                <input type="hidden" name="notificationId" value={note.id} />
                <Button type="submit" size="sm" variant="ghost">{t3("dismiss")}</Button>
              </form>
            </div>
          ))}
        </section>
      ) : null}

      {posts?.length ? (
        <ul className="flex flex-col gap-3">
          {posts.map((post) => {
            const job = (jobs ?? []).find((item) => item.post_id === post.id);
            return (
              <li key={post.id} className="rounded-xl border border-border bg-card p-4">
                <p className="text-sm">{post.body}</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {post.status} · {post.post_format}
                  {post.external_post_id ? ` · ${post.external_post_id}` : ""}
                  {job ? ` · job ${job.status} (${job.attempt_count})` : ""}
                </p>
                {post.failure_reason ? <p className="mt-1 text-sm text-destructive">{post.failure_reason}</p> : null}
                {job?.status === "failed" && canEdit(context.session.role) ? <div className="mt-3"><RetryButton jobId={job.id} /></div> : null}
              </li>
            );
          })}
        </ul>
      ) : <p className="text-sm text-muted-foreground">{t("noJobs")}</p>}
    </div>
  );
}
