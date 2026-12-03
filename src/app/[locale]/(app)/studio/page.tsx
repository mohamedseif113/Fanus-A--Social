import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/layout/page-header";
import { DraftActions, DraftEditForm, StudioForms } from "@/components/studio/studio-forms";
import { aiPublicStatus } from "@/lib/ai/config";
import { canEdit, workspaceContext } from "@/lib/workspace/access";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Modules.studio" });
  return { title: t("title") };
}

export default async function StudioPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const heading = await getTranslations("Modules.studio");
  const t = await getTranslations("Phase2");
  const context = await workspaceContext();
  const ai = aiPublicStatus();
  if (!context.ok) return <PageHeader title={heading("title")} description={heading("description")} />;
  const { data: drafts } = await context.supabase
    .from("content_drafts")
    .select("id, title, body, language, platform, hashtags, status, created_at")
    .eq("organization_id", context.session.organizationId)
    .order("created_at", { ascending: false })
    .limit(30);
  const writable = canEdit(context.session.role);
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={heading("title")} description={heading("description")} />
      {!ai.configured ? <p className="rounded-xl border border-border bg-card p-5 text-sm">{t("missing")} {ai.missing.join(", ")}</p> : null}
      <StudioForms canWrite={writable} />
      {drafts?.length ? (
        <ul className="flex flex-col gap-3">
          {drafts.map((draft) => (
            <li key={draft.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-sm font-medium">
                    {draft.title || draft.language.toUpperCase()} ·{" "}
                    <span className="text-muted-foreground">{draft.platform ?? "generic"} · {draft.status}</span>
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{draft.body}</p>
                  {draft.hashtags?.length ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {draft.hashtags.map((h) => `#${h}`).join(" ")}
                    </p>
                  ) : null}
                </div>
                {writable ? <DraftActions draftId={draft.id} /> : null}
              </div>
              {writable ? <DraftEditForm draft={draft} /> : null}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground">{t("noDrafts")}</p>}
    </div>
  );
}
