"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  cancelScheduledPost,
  queueApprovedPost,
  reviewPost,
  scheduleDraft,
  updateScheduledPost,
} from "@/lib/content/actions";
import { Button } from "@/components/ui/button";

export function ScheduleForm({
  drafts,
  accounts,
  assets,
  requireApproval,
}: {
  drafts: { id: string; title: string | null }[];
  accounts: { id: string; name: string; provider: string }[];
  assets: { id: string; prompt: string | null; format: string | null }[];
  requireApproval: boolean;
}) {
  const t = useTranslations("Phase2");
  const t3 = useTranslations("Phase3.calendar");
  const [state, action, pending] = useActionState(scheduleDraft, {});
  return (
    <form action={action} className="grid gap-3 rounded-xl border border-border bg-card p-5 md:grid-cols-3">
      <select name="draftId" required className="h-10 rounded-md border border-border bg-background px-3 text-sm">
        {drafts.map((draft) => (
          <option key={draft.id} value={draft.id}>
            {draft.title || draft.id.slice(0, 8)}
          </option>
        ))}
      </select>
      <select name="accountId" required className="h-10 rounded-md border border-border bg-background px-3 text-sm">
        {accounts.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name} ({account.provider === "instagram" ? "IG" : "FB"})
          </option>
        ))}
      </select>
      <select name="postFormat" className="h-10 rounded-md border border-border bg-background px-3 text-sm" defaultValue="feed">
        <option value="feed">Feed Post</option>
        <option value="story">Instagram Story (9:16)</option>
        <option value="carousel">Carousel</option>
        <option value="reel">Reel</option>
      </select>
      <select name="mediaAssetId" className="h-10 rounded-md border border-border bg-background px-3 text-sm">
        <option value="">{t3("noMedia")}</option>
        {assets.map((asset) => (
          <option key={asset.id} value={asset.id}>
            {(asset.format ? `[${asset.format}] ` : "") + (asset.prompt || asset.id.slice(0, 8)).slice(0, 48)}
          </option>
        ))}
      </select>
      <input name="when" type="datetime-local" required className="h-10 rounded-md border border-border bg-background px-3 text-sm" />
      <select
        name="approval"
        className="h-10 rounded-md border border-border bg-background px-3 text-sm"
        defaultValue={requireApproval ? "request" : "schedule"}
      >
        <option value="request">{t("requestApproval")}</option>
        <option value="schedule">{t("schedule")}</option>
      </select>
      {state.error ? <p className="text-sm text-destructive md:col-span-3">{state.error}</p> : null}
      {state.notice ? <p className="text-sm md:col-span-3">{state.notice}</p> : null}
      <div className="md:col-span-3">
        <Button type="submit" disabled={pending || drafts.length === 0 || accounts.length === 0}>
          {t("schedule")}
        </Button>
      </div>
    </form>
  );
}

export function ReviewButtons({ postId }: { postId: string }) {
  const t = useTranslations("Phase2");
  const [state, action, pending] = useActionState(reviewPost, {});
  return (
    <form action={action} className="mt-2 flex flex-wrap gap-1.5">
      <input type="hidden" name="postId" value={postId} />
      <Button name="decision" value="approved" type="submit" size="sm" disabled={pending}>{t("approve")}</Button>
      <Button name="decision" value="rejected" type="submit" size="sm" variant="outline" disabled={pending}>{t("reject")}</Button>
      {state.error ? <p className="w-full text-xs text-destructive">{state.error}</p> : null}
    </form>
  );
}

export function QueuePostButton({ postId }: { postId: string }) {
  const t3 = useTranslations("Phase3.calendar");
  const [state, action, pending] = useActionState(queueApprovedPost, {});
  return (
    <form action={action} className="mt-2 flex flex-col gap-1">
      <input type="hidden" name="postId" value={postId} />
      <Button type="submit" size="sm" disabled={pending}>{t3("queuePost")}</Button>
      {state.error ? <p className="text-xs text-destructive">{state.error}</p> : null}
    </form>
  );
}

export function PostEditForm({
  postId,
  body,
  localWhen,
}: {
  postId: string;
  body: string;
  localWhen: string;
}) {
  const t3 = useTranslations("Phase3.calendar");
  const [state, action, pending] = useActionState(updateScheduledPost, {});
  return (
    <details className="mt-2 border-t border-border pt-2 text-xs">
      <summary className="cursor-pointer font-medium text-primary">{t3("editPost")}</summary>
      <form action={action} className="mt-2 flex flex-col gap-1.5">
        <input type="hidden" name="postId" value={postId} />
        <textarea name="body" defaultValue={body} required className="min-h-16 rounded border border-border bg-background p-1.5 text-xs" />
        <input name="when" type="datetime-local" defaultValue={localWhen} required className="h-8 rounded border border-border bg-background px-1.5 text-xs" />
        <div className="flex gap-1.5">
          <Button type="submit" size="sm" variant="outline" disabled={pending}>{t3("savePost")}</Button>
        </div>
        {state.error ? <p className="text-xs text-destructive">{state.error}</p> : null}
        {state.notice ? <p className="text-xs text-muted-foreground">{state.notice}</p> : null}
      </form>
      <form action={cancelScheduledPost} className="mt-1.5">
        <input type="hidden" name="postId" value={postId} />
        <Button type="submit" size="sm" variant="ghost">{t3("cancelPost")}</Button>
      </form>
    </details>
  );
}
