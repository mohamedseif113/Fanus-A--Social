"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { deleteDraft, duplicateDraft, generateDraftAction, saveManualDraft } from "@/lib/content/actions";
import { Button } from "@/components/ui/button";

export function StudioForms({ canWrite }: { canWrite: boolean }) {
  const t = useTranslations("Phase2");
  const t3 = useTranslations("Phase3.studio");
  const [generated, generate, generating] = useActionState(generateDraftAction, {});
  const [saved, save, saving] = useActionState(saveManualDraft, {});
  if (!canWrite) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form action={generate} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
        <select name="task" className="h-10 rounded-md border border-border bg-background px-3 text-sm" defaultValue="caption">
          <option value="caption">Caption</option>
          <option value="ideas">Ideas</option>
          <option value="rewrite">Rewrite</option>
          <option value="hashtags">Hashtags</option>
        </select>
        <div className="grid grid-cols-2 gap-2">
          <select name="language" className="h-10 rounded-md border border-border bg-background px-3 text-sm" defaultValue="tr">
            <option value="tr">Türkçe</option>
            <option value="en">English</option>
            <option value="ar">العربية</option>
          </select>
          <select name="tone" className="h-10 rounded-md border border-border bg-background px-3 text-sm" defaultValue="professional">
            <option value="professional">Professional</option>
            <option value="friendly">Friendly</option>
            <option value="bold">Bold</option>
            <option value="informative">Informative</option>
          </select>
          <select name="platform" className="h-10 rounded-md border border-border bg-background px-3 text-sm" defaultValue="instagram">
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
            <option value="generic">Generic</option>
          </select>
          <select name="length" className="h-10 rounded-md border border-border bg-background px-3 text-sm" defaultValue="short">
            <option value="short">Short</option>
            <option value="long">Long</option>
          </select>
        </div>
        <textarea name="brief" required placeholder={t("brief")} className="min-h-24 rounded-md border border-border bg-background p-3 text-sm" />
        <textarea name="sourceText" placeholder={t("draftBody")} className="min-h-20 rounded-md border border-border bg-background p-3 text-sm" />
        {generated.error ? <p className="text-sm text-destructive">{generated.error}</p> : null}
        {generated.caption ? (
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3 text-sm">
            <p className="whitespace-pre-wrap">{generated.caption}</p>
            {generated.alternative ? (
              <p className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{t3("alternative")}:</span> {generated.alternative}
              </p>
            ) : null}
            {generated.hashtags?.length ? (
              <p className="text-xs text-muted-foreground">
                {generated.hashtags.map((h) => `#${h}`).join(" ")}
              </p>
            ) : null}
            {generated.ideas?.length ? (
              <ul className="list-disc pl-4 text-xs text-muted-foreground">
                {generated.ideas.map((idea, i) => <li key={i}>{idea}</li>)}
              </ul>
            ) : null}
          </div>
        ) : null}
        <Button type="submit" disabled={generating}>{t("generate")}</Button>
      </form>
      <form action={save} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
        <input name="title" placeholder={t3("draftTitlePlaceholder")} className="h-10 rounded-md border border-border bg-background px-3 text-sm" />
        <div className="grid grid-cols-2 gap-2">
          <select name="language" className="h-10 rounded-md border border-border bg-background px-3 text-sm" defaultValue="tr">
            <option value="tr">Türkçe</option>
            <option value="en">English</option>
            <option value="ar">العربية</option>
          </select>
          <select name="platform" className="h-10 rounded-md border border-border bg-background px-3 text-sm" defaultValue="instagram">
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
            <option value="generic">Generic</option>
          </select>
        </div>
        <textarea name="body" required placeholder={t("draftBody")} className="min-h-32 rounded-md border border-border bg-background p-3 text-sm" />
        <input name="hashtags" placeholder={t3("hashtagsPlaceholder")} className="h-10 rounded-md border border-border bg-background px-3 text-sm" />
        {saved.error ? <p className="text-sm text-destructive">{saved.error}</p> : null}
        {saved.notice ? <p className="text-sm">{saved.notice}</p> : null}
        <Button type="submit" disabled={saving}>{t("saveDraft")}</Button>
      </form>
    </div>
  );
}

export function DraftEditForm({
  draft,
}: {
  draft: {
    id: string;
    title: string | null;
    body: string;
    language: string;
    platform: string | null;
    hashtags: string[];
  };
}) {
  const t3 = useTranslations("Phase3.studio");
  const [state, action, pending] = useActionState(saveManualDraft, {});
  return (
    <form action={action} className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
      <input type="hidden" name="draftId" value={draft.id} />
      <div className="grid gap-2 sm:grid-cols-3">
        <input
          name="title"
          defaultValue={draft.title ?? ""}
          placeholder={t3("draftTitlePlaceholder")}
          className="h-9 rounded-md border border-border bg-background px-2.5 text-sm"
        />
        <select name="language" defaultValue={draft.language} className="h-9 rounded-md border border-border bg-background px-2 text-sm">
          <option value="tr">Türkçe</option>
          <option value="en">English</option>
          <option value="ar">العربية</option>
        </select>
        <select name="platform" defaultValue={draft.platform ?? "generic"} className="h-9 rounded-md border border-border bg-background px-2 text-sm">
          <option value="instagram">Instagram</option>
          <option value="facebook">Facebook</option>
          <option value="generic">Generic</option>
        </select>
      </div>
      <textarea name="body" defaultValue={draft.body} required className="min-h-24 rounded-md border border-border bg-background p-2.5 text-sm" />
      <input
        name="hashtags"
        defaultValue={draft.hashtags.join(", ")}
        placeholder={t3("hashtagsPlaceholder")}
        className="h-9 rounded-md border border-border bg-background px-2.5 text-sm"
      />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" variant="outline" disabled={pending}>{t3("updateDraft")}</Button>
        {state.error ? <span className="text-xs text-destructive">{state.error}</span> : null}
        {state.notice ? <span className="text-xs text-muted-foreground">{state.notice}</span> : null}
      </div>
    </form>
  );
}

export function DraftActions({ draftId }: { draftId: string }) {
  const t = useTranslations("Phase2");
  return (
    <div className="flex gap-2">
      <form action={duplicateDraft}><input type="hidden" name="draftId" value={draftId} /><Button type="submit" variant="outline" size="sm">{t("duplicate")}</Button></form>
      <form action={deleteDraft}><input type="hidden" name="draftId" value={draftId} /><Button type="submit" variant="outline" size="sm">{t("delete")}</Button></form>
    </div>
  );
}
