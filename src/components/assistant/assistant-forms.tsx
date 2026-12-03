"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  approveStrategyAction,
  generateStrategyItemImageAction,
  generateWeeklyStrategyAction,
  updateStrategyItemAction,
} from "@/lib/ai/assistant-actions";
import { Button } from "@/components/ui/button";

export function AssistantPromptForm({ defaultWeekStart }: { defaultWeekStart: string }) {
  const t = useTranslations("Phase3.assistant");
  const [state, action, pending] = useActionState(generateWeeklyStrategyAction, {});
  return (
    <form action={action} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
      <div className="grid gap-3 md:grid-cols-4">
        <label className="flex flex-col gap-1.5 text-sm md:col-span-3">
          <span className="font-medium">{t("promptLabel")}</span>
          <textarea
            name="prompt"
            required
            defaultValue={t("defaultPrompt")}
            className="min-h-20 rounded-md border border-border bg-background p-3 text-sm"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">{t("weekStart")}</span>
          <input
            type="date"
            name="weekStart"
            defaultValue={defaultWeekStart}
            className="h-10 rounded-md border border-border bg-background px-3 text-sm"
          />
        </label>
      </div>
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      {state.notice ? <p className="text-sm text-foreground">{state.notice}</p> : null}
      <div>
        <Button type="submit" disabled={pending}>{t("generateButton")}</Button>
      </div>
    </form>
  );
}

export function StrategyReviewControls({ strategyId }: { strategyId: string }) {
  const t = useTranslations("Phase3.assistant");
  const [state, action, pending] = useActionState(approveStrategyAction, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="strategyId" value={strategyId} />
      <Button name="decision" value="approved" type="submit" disabled={pending}>
        {t("approveStrategy")}
      </Button>
      <Button name="decision" value="rejected" type="submit" variant="outline" disabled={pending}>
        {t("rejectStrategy")}
      </Button>
      {state.error ? <p className="w-full text-sm text-destructive">{state.error}</p> : null}
      {state.notice ? <p className="w-full text-sm text-foreground">{state.notice}</p> : null}
    </form>
  );
}

export function StrategyItemCard({
  item,
  localWhen,
  accounts,
  assets,
  imageUrl,
  canEditItems,
  editable,
}: {
  item: {
    id: string;
    social_account_id: string | null;
    platform: string;
    format: string;
    topic: string;
    caption: string;
    hashtags: string[];
    creative_brief: string;
    image_prompt: string;
    media_asset_id: string | null;
    status: string;
  };
  localWhen: string;
  accounts: { id: string; name: string; provider: string }[];
  assets: { id: string; prompt: string | null; format: string | null }[];
  imageUrl: string | null;
  canEditItems: boolean;
  editable: boolean;
}) {
  const t = useTranslations("Phase3.assistant");
  const [saveState, saveAction, saving] = useActionState(updateStrategyItemAction, {});
  const [imgState, imgAction, generatingImg] = useActionState(generateStrategyItemImageAction, {});

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          {item.topic} · <span className="text-muted-foreground">{item.platform} · {item.format} · {item.status}</span>
        </p>
        {canEditItems && editable ? (
          <form action={imgAction}>
            <input type="hidden" name="itemId" value={item.id} />
            <Button type="submit" size="sm" variant="outline" disabled={generatingImg}>
              {t("generateItemImage")}
            </Button>
          </form>
        ) : null}
      </div>

      {imgState.error ? <p className="mt-2 text-xs text-destructive">{imgState.error}</p> : null}
      {imgState.notice ? <p className="mt-2 text-xs text-foreground">{imgState.notice}</p> : null}

      <div className="mt-3 grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-2">
          {imageUrl ? (
            <img src={imageUrl} alt={item.topic} className="max-h-64 w-full rounded-lg border border-border object-cover" />
          ) : (
            <div className="grid min-h-36 place-items-center rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
              {t("noItemImage")}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{t("creativeBrief")}:</span> {item.creative_brief}
          </p>
        </div>

        {canEditItems && editable ? (
          <form action={saveAction} className="grid gap-2 lg:col-span-2">
            <input type="hidden" name="itemId" value={item.id} />
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                name="topic"
                defaultValue={item.topic}
                className="h-9 rounded-md border border-border bg-background px-2.5 text-sm sm:col-span-2"
              />
              <select
                name="format"
                defaultValue={item.format}
                className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              >
                <option value="feed">Feed</option>
                <option value="story">Instagram Story (9:16)</option>
                <option value="carousel">Carousel</option>
                <option value="reel">Reel</option>
              </select>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                name="socialAccountId"
                defaultValue={item.social_account_id ?? ""}
                className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              >
                <option value="">{t("unassignedAccount")}</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.provider})
                  </option>
                ))}
              </select>
              <input
                type="datetime-local"
                name="when"
                defaultValue={localWhen}
                className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              />
              <select
                name="mediaAssetId"
                defaultValue={item.media_asset_id ?? ""}
                className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              >
                <option value="">{t("noMediaOption")}</option>
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {(asset.prompt || asset.format || asset.id.slice(0, 8)).slice(0, 42)}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              name="caption"
              defaultValue={item.caption}
              className="min-h-24 rounded-md border border-border bg-background p-2.5 text-sm"
            />
            <input
              name="hashtags"
              defaultValue={item.hashtags.join(", ")}
              placeholder="hashtag1, hashtag2"
              className="h-9 rounded-md border border-border bg-background px-2.5 text-sm"
            />
            <input
              name="imagePrompt"
              defaultValue={item.image_prompt}
              placeholder={t("imagePromptLabel")}
              className="h-9 rounded-md border border-border bg-background px-2.5 text-sm"
            />
            <div className="flex items-center gap-3">
              <Button type="submit" size="sm" variant="outline" disabled={saving}>
                {t("saveItem")}
              </Button>
              {saveState.error ? <span className="text-xs text-destructive">{saveState.error}</span> : null}
              {saveState.notice ? <span className="text-xs text-muted-foreground">{saveState.notice}</span> : null}
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-2 text-sm lg:col-span-2">
            <p className="whitespace-pre-wrap">{item.caption}</p>
            {item.hashtags.length ? (
              <p className="text-xs text-muted-foreground">
                {item.hashtags.map((h) => `#${h}`).join(" ")}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
