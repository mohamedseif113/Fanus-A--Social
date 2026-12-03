"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/forms/state";
import { openAiKey } from "@/lib/ai/config";
import { canEdit, canManage, workspaceContext } from "@/lib/workspace/access";
import type { BrandProfile } from "@/types/database";

const formats = {
  square_1_1: { size: "1024x1024", width: 1024, height: 1024 },
  portrait_4_5: { size: "1024x1536", width: 1024, height: 1536 },
  story_9_16: { size: "1024x1536", width: 1024, height: 1536 },
  landscape_1_91_1: { size: "1536x1024", width: 1536, height: 1024 },
} as const;

export async function generateImageAction(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot generate images." };
  const key = openAiKey();
  if (!key) return { error: "OPENAI_API_KEY is not configured." };
  const parsed = z
    .object({
      prompt: z.string().trim().min(3).max(2000),
      format: z.enum(["square_1_1", "portrait_4_5", "story_9_16", "landscape_1_91_1"]),
      applyBrandStyle: z.boolean(),
    })
    .safeParse({
      prompt: formData.get("prompt"),
      format: formData.get("format"),
      applyBrandStyle: formData.get("applyBrandStyle") === "on",
    });
  if (!parsed.success) return { error: "Enter a prompt and choose a format." };

  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await context.supabase
    .from("ai_generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", context.session.userId)
    .gte("created_at", since);
  if ((count ?? 0) >= 8) {
    return { error: "Too many generation requests. Wait a minute and try again." };
  }

  let finalPrompt = parsed.data.prompt;
  if (parsed.data.applyBrandStyle) {
    const { data: org } = await context.supabase
      .from("organizations")
      .select("name, brand_profile")
      .eq("id", context.session.organizationId)
      .maybeSingle();
    const brand = (org?.brand_profile ?? {}) as BrandProfile;
    const styleHints = [
      brand.companyName || org?.name ? `Brand: ${brand.companyName || org?.name}` : "",
      brand.visualStyle ? `Visual style: ${brand.visualStyle}` : "",
      parsed.data.format === "story_9_16" ? "Vertical 9:16 Instagram Story composition with safe margins at top and bottom." : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (styleHints) {
      finalPrompt = `${parsed.data.prompt}\n${styleHints}`.slice(0, 2000);
    }
  }

  const format = formats[parsed.data.format];
  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-image-1", prompt: finalPrompt, size: format.size }),
  });
  const payload = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    data?: { b64_json?: string }[];
  } | null;
  const b64 = payload?.data?.[0]?.b64_json;
  if (!response.ok || !b64) {
    await context.supabase.from("ai_generations").insert({
      organization_id: context.session.organizationId,
      user_id: context.session.userId,
      kind: "image",
      model: "gpt-image-1",
      status: "failed",
      error: payload?.error?.message ?? `OpenAI image error (${response.status})`,
    });
    return { error: payload?.error?.message ?? "The image provider did not return an image." };
  }
  const bytes = Buffer.from(b64, "base64");
  const path = `${context.session.organizationId}/${crypto.randomUUID()}.png`;
  const { error: uploadError } = await context.supabase.storage.from("media").upload(path, bytes, {
    contentType: "image/png",
    upsert: false,
  });
  if (uploadError) return { error: uploadError.message };
  const { error } = await context.supabase.from("media_assets").insert({
    organization_id: context.session.organizationId,
    created_by: context.session.userId,
    storage_path: path,
    mime_type: "image/png",
    width: format.width,
    height: format.height,
    format: parsed.data.format,
    prompt: finalPrompt,
    provider: "openai",
  });
  await context.supabase.from("ai_generations").insert({
    organization_id: context.session.organizationId,
    user_id: context.session.userId,
    kind: "image",
    model: "gpt-image-1",
    status: error ? "failed" : "succeeded",
    error: error?.message ?? null,
  });
  if (error) return { error: error.message };
  revalidatePath("/[locale]/images", "page");
  return { notice: "The image was stored in the workspace media library." };
}

export async function uploadImageAction(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot upload images." };
  const file = formData.get("file");
  const format = z
    .enum(["square_1_1", "portrait_4_5", "story_9_16", "landscape_1_91_1"])
    .optional()
    .safeParse(formData.get("format") || undefined);
  if (!(file instanceof File) || file.size === 0 || file.size > 8_000_000) {
    return { error: "Choose an image under 8 MB." };
  }
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    return { error: "Use a PNG, JPEG, or WebP image." };
  }
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${context.session.organizationId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await context.supabase.storage.from("media").upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (uploadError) return { error: uploadError.message };
  const { error } = await context.supabase.from("media_assets").insert({
    organization_id: context.session.organizationId,
    created_by: context.session.userId,
    storage_path: path,
    mime_type: file.type,
    format: format.success ? (format.data ?? null) : null,
    provider: "upload",
  });
  revalidatePath("/[locale]/images", "page");
  return error ? { error: error.message } : { notice: "The image was uploaded." };
}

export async function deleteImageAction(formData: FormData) {
  const context = await workspaceContext();
  if (!context.ok || !canManage(context.session.role)) return;
  const assetId = z.string().uuid().safeParse(formData.get("assetId"));
  if (!assetId.success) return;
  const { data: asset } = await context.supabase
    .from("media_assets")
    .select("id, storage_path")
    .eq("id", assetId.data)
    .eq("organization_id", context.session.organizationId)
    .maybeSingle();
  if (!asset) return;
  await context.supabase.storage.from("media").remove([asset.storage_path]);
  await context.supabase
    .from("media_assets")
    .delete()
    .eq("id", asset.id)
    .eq("organization_id", context.session.organizationId);
  revalidatePath("/[locale]/images", "page");
}
