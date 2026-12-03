import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PostEditForm, QueuePostButton, ReviewButtons, ScheduleForm } from "@/components/calendar/schedule-form";
import { PageHeader } from "@/components/layout/page-header";
import { addDaysToIsoDate, currentMondayIso } from "@/lib/ai/strategy-prompts";
import { utcToZonedInput } from "@/lib/time/zoned";
import { canApprove, canEdit, workspaceContext } from "@/lib/workspace/access";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ view?: string; month?: string; week?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Modules.calendar" });
  return { title: t("title") };
}

function shiftMonth(year: number, monthIndex: number, delta: number) {
  const d = new Date(Date.UTC(year, monthIndex + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function CalendarPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const heading = await getTranslations("Modules.calendar");
  const t = await getTranslations("Phase2");
  const t3 = await getTranslations("Phase3.calendar");
  const context = await workspaceContext();
  if (!context.ok) return <PageHeader title={heading("title")} description={heading("description")} />;

  const { data: organization } = await context.supabase
    .from("organizations")
    .select("timezone, require_approval")
    .eq("id", context.session.organizationId)
    .single();
  const timeZone = organization?.timezone || "Europe/Istanbul";
  const requireApproval = organization?.require_approval ?? true;

  const [{ data: posts }, { data: drafts }, { data: accounts }, { data: assets }] = await Promise.all([
    context.supabase
      .from("posts")
      .select("id, body, status, post_format, scheduled_at, social_account_id")
      .eq("organization_id", context.session.organizationId)
      .not("scheduled_at", "is", null)
      .order("scheduled_at"),
    context.supabase
      .from("content_drafts")
      .select("id, title")
      .eq("organization_id", context.session.organizationId)
      .order("created_at", { ascending: false })
      .limit(50),
    context.supabase
      .from("social_accounts")
      .select("id, name, provider")
      .eq("organization_id", context.session.organizationId)
      .eq("status", "connected"),
    context.supabase
      .from("media_assets")
      .select("id, prompt, format")
      .eq("organization_id", context.session.organizationId)
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  const accountMap = new Map((accounts ?? []).map((a) => [a.id, a]));
  const view = query.view === "week" ? "week" : "month";
  const anchor = query.month && /^\d{4}-\d{2}$/.test(query.month) ? new Date(`${query.month}-01T00:00:00Z`) : new Date();
  const year = anchor.getUTCFullYear();
  const monthIdx = anchor.getUTCMonth();
  const currentMonthKey = `${year}-${String(monthIdx + 1).padStart(2, "0")}`;
  const prevMonthKey = shiftMonth(year, monthIdx, -1);
  const nextMonthKey = shiftMonth(year, monthIdx, 1);

  const weekStart =
    query.week && /^\d{4}-\d{2}-\d{2}$/.test(query.week) ? query.week : currentMondayIso();
  const prevWeek = addDaysToIsoDate(weekStart, -7);
  const nextWeek = addDaysToIsoDate(weekStart, 7);

  const firstWeekday = (new Date(Date.UTC(year, monthIdx, 1)).getUTCDay() + 6) % 7; // Monday = 0
  const days = view === "week" ? 7 : new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();

  const cells = Array.from({ length: days }, (_, index) => {
    const key =
      view === "week"
        ? addDaysToIsoDate(weekStart, index)
        : `${currentMonthKey}-${String(index + 1).padStart(2, "0")}`;
    const items = (posts ?? []).filter(
      (post) => post.scheduled_at && utcToZonedInput(post.scheduled_at, timeZone).startsWith(key),
    );
    return { key, items };
  });

  const editable = canEdit(context.session.role);
  const approvable = canApprove(context.session.role);
  const weekdayKeys = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={heading("title")} description={heading("description")} />
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-muted-foreground">
          {t("timezone")} {timeZone} · {requireApproval ? t3("approvalRequiredOn") : t3("approvalRequiredOff")}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <a className="font-medium text-primary" href={`?view=month&month=${currentMonthKey}`}>{t3("monthView")}</a>
          <a className="font-medium text-primary" href={`?view=week&week=${weekStart}`}>{t3("weekView")}</a>
          {view === "month" ? (
            <>
              <a className="rounded border border-border px-2 py-1 text-xs" href={`?view=month&month=${prevMonthKey}`}>← {prevMonthKey}</a>
              <span className="text-xs font-medium">{currentMonthKey}</span>
              <a className="rounded border border-border px-2 py-1 text-xs" href={`?view=month&month=${nextMonthKey}`}>{nextMonthKey} →</a>
            </>
          ) : (
            <>
              <a className="rounded border border-border px-2 py-1 text-xs" href={`?view=week&week=${prevWeek}`}>← {prevWeek}</a>
              <span className="text-xs font-medium">{weekStart}</span>
              <a className="rounded border border-border px-2 py-1 text-xs" href={`?view=week&week=${nextWeek}`}>{nextWeek} →</a>
            </>
          )}
        </div>
      </div>

      {editable ? (
        <ScheduleForm
          drafts={drafts ?? []}
          accounts={accounts ?? []}
          assets={assets ?? []}
          requireApproval={requireApproval}
        />
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
        {weekdayKeys.map((day) => (
          <p key={day} className="hidden px-2 text-xs font-medium text-muted-foreground lg:block">
            {t3(`weekdays.${day}`)}
          </p>
        ))}
        {view === "month"
          ? Array.from({ length: firstWeekday }, (_, i) => (
              <div key={`pad-${i}`} className="hidden min-h-24 rounded-lg border border-dashed border-border/60 lg:block" />
            ))
          : null}
        {cells.map((cell) => (
          <section key={cell.key} className="min-h-28 rounded-lg border border-border bg-card p-2">
            <p className="text-xs font-medium text-muted-foreground">{cell.key}</p>
            {cell.items.map((post) => {
              const acc = post.social_account_id ? accountMap.get(post.social_account_id) : null;
              const localWhen = post.scheduled_at ? utcToZonedInput(post.scheduled_at, timeZone) : "";
              const canModify =
                editable && ["draft", "pending_approval", "approved", "scheduled"].includes(post.status);
              return (
                <div key={post.id} className="mt-2 rounded-md border border-border bg-background p-2">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {localWhen.slice(11, 16)} · {acc?.name ?? "—"} · {post.post_format}
                  </p>
                  <p className="mt-1 line-clamp-3 text-xs">{post.body}</p>
                  <p className="mt-1 text-[11px] font-medium text-primary">{post.status}</p>
                  {post.status === "pending_approval" && approvable ? <ReviewButtons postId={post.id} /> : null}
                  {post.status === "approved" && (editable || approvable) ? <QueuePostButton postId={post.id} /> : null}
                  {canModify && localWhen ? <PostEditForm postId={post.id} body={post.body} localWhen={localWhen} /> : null}
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}
