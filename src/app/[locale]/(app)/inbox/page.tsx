import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ConversationStatusForm, ReplyForm, SyncButton } from "@/components/inbox/inbox-forms";
import { PageHeader } from "@/components/layout/page-header";
import { canEdit, workspaceContext } from "@/lib/workspace/access";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Modules.inbox" });
  return { title: t("title") };
}

export default async function InboxPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const heading = await getTranslations("Modules.inbox");
  const t = await getTranslations("Phase2");
  const t3 = await getTranslations("Phase3.inbox");
  const context = await workspaceContext();
  if (!context.ok) return <PageHeader title={heading("title")} description={heading("description")} />;

  const [{ data: conversations }, { data: comments }] = await Promise.all([
    context.supabase
      .from("conversations")
      .select("id, participant_name, channel, status, last_message_at")
      .eq("organization_id", context.session.organizationId)
      .order("last_message_at", { ascending: false })
      .limit(30),
    context.supabase
      .from("social_comments")
      .select("id, author_name, body, created_at")
      .eq("organization_id", context.session.organizationId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const ids = (conversations ?? []).map((conversation) => conversation.id);
  const { data: messages } = ids.length
    ? await context.supabase
        .from("conversation_messages")
        .select("conversation_id, direction, body, created_at")
        .in("conversation_id", ids)
        .order("created_at", { ascending: true })
        .limit(150)
    : { data: [] };

  const editable = canEdit(context.session.role);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={heading("title")} description={heading("description")} />
      {editable ? <SyncButton /> : null}
      {conversations?.length ? conversations.map((conversation) => (
        <article key={conversation.id} className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium">{conversation.participant_name || conversation.channel}</h2>
              <p className="text-xs text-muted-foreground">{conversation.channel} · {conversation.status}</p>
            </div>
            {editable ? <ConversationStatusForm conversationId={conversation.id} status={conversation.status} /> : null}
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {(messages ?? [])
              .filter((message) => message.conversation_id === conversation.id)
              .slice(-8)
              .map((message, index) => (
                <li key={`${conversation.id}-${index}`} className="text-sm">
                  <span className="font-medium">{message.direction === "outbound" ? t3("youPrefix") : ""}</span>
                  {message.body}
                </li>
              ))}
          </ul>
          {editable ? <ReplyForm conversationId={conversation.id} /> : null}
        </article>
      )) : <p className="text-sm text-muted-foreground">{t("noMessages")}</p>}

      {comments?.length ? (
        <section className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold">{t3("recentComments")}</h2>
          <ul className="divide-y divide-border text-sm">
            {comments.map((comment) => (
              <li key={comment.id} className="py-2">
                <p className="font-medium">{comment.author_name || t3("commentAuthorFallback")}</p>
                <p className="text-muted-foreground">{comment.body}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
