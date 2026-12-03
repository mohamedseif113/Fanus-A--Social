"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { deleteImageAction, generateImageAction, uploadImageAction } from "@/lib/images/actions";
import { Button } from "@/components/ui/button";

export function ImageForms() {
  const t = useTranslations("Phase2");
  const t3 = useTranslations("Phase3.images");
  const [generated, generate, generating] = useActionState(generateImageAction, {});
  const [uploaded, upload, uploading] = useActionState(uploadImageAction, {});
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form action={generate} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
        <textarea name="prompt" required placeholder={t("prompt")} className="min-h-28 rounded-md border border-border bg-background p-3 text-sm" />
        <select name="format" className="h-10 rounded-md border border-border bg-background px-3 text-sm" defaultValue="square_1_1">
          <option value="square_1_1">1:1 · Instagram / Facebook Feed</option>
          <option value="portrait_4_5">4:5 · Instagram Portrait Feed</option>
          <option value="story_9_16">9:16 · Instagram Story</option>
          <option value="landscape_1_91_1">1.91:1 · Facebook Landscape</option>
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="applyBrandStyle" defaultChecked />
          {t3("applyBrandStyle")}
        </label>
        {generated.error ? <p className="text-sm text-destructive">{generated.error}</p> : null}
        {generated.notice ? <p className="text-sm">{generated.notice}</p> : null}
        <Button type="submit" disabled={generating}>{t("generate")}</Button>
      </form>
      <form action={upload} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
        <input name="file" type="file" accept="image/png,image/jpeg,image/webp" required className="text-sm" />
        <select name="format" className="h-10 rounded-md border border-border bg-background px-3 text-sm" defaultValue="square_1_1">
          <option value="square_1_1">1:1 · Feed</option>
          <option value="portrait_4_5">4:5 · Portrait</option>
          <option value="story_9_16">9:16 · Instagram Story</option>
          <option value="landscape_1_91_1">1.91:1 · Landscape</option>
        </select>
        {uploaded.error ? <p className="text-sm text-destructive">{uploaded.error}</p> : null}
        {uploaded.notice ? <p className="text-sm">{uploaded.notice}</p> : null}
        <Button type="submit" disabled={uploading}>{t("upload")}</Button>
      </form>
    </div>
  );
}

export function DeleteImageButton({ assetId }: { assetId: string }) {
  const t = useTranslations("Phase2");
  return (
    <form action={deleteImageAction}>
      <input type="hidden" name="assetId" value={assetId} />
      <Button type="submit" size="sm" variant="outline">{t("delete")}</Button>
    </form>
  );
}
