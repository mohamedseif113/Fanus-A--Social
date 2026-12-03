"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/forms/state";
import { openAiKey } from "@/lib/ai/config";
import { generateWeeklyStrategyForOrg } from "@/lib/ai/assistant";
import { imageFormatForPostFormat } from "@/lib/ai/strategy-prompts";
import { canApprove, canEdit, workspaceContext } from "@/lib/workspace/access";
import { zonedLocalToUtc } from "@/lib/time/zoned";

const formatSizes = {
  square_1_1: { size: "1024x1024", width: 1024, height: 1024 },
  portrait_4_5: { size: "1024x1536", width: 1024, height: 1536 },
  story_9_16: { size: "1024x1536", width: 1024, height: 1536 },
  landscape_1_91_1: { size: "1536x1024", width: 1536, height: 1024 },
} as const;

export async function generateWeeklyStrategyAction(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot generate strategies." };

  const parsed = z
    .object({
      prompt: z.string().trim().min(3).max(2000),
      weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    })
    .safeParse({
      prompt: formData.get("prompt"),
      weekStart: formData.get("weekStart") || undefined,
    });

  if (!parsed.success) return { error: "Enter a strategy prompt or question." };

  const result = await generateWeeklyStrategyForOrg({
    client: context.supabase,
    organizationId: context.session.organizationId,
    userId: context.session.userId,
    prompt: parsed.data.prompt,
    weekStart: parsed.data.weekStart,
  });

  if (!result.ok) return { error: result.error };
  revalidatePath("/[locale]/assistant", "page");
  return { notice: "Weekly marketing strategy generated. Review the items before approving." };
}

export async function updateStrategyItemAction(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot edit strategy items." };

  const parsed = z
    .object({
      itemId: z.string().uuid(),
      topic: z.string().trim().min(2).max(200),
      caption: z.string().trim().min(2).max(4000),
      hashtags: z.string().trim().max(400).optional(),
      imagePrompt: z.string().trim().max(1500).optional(),
      format: z.enum(["feed", "story", "reel", "carousel"]),
      when: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).optional(),
      socialAccountId: z.string().uuid().optional(),
      mediaAssetId: z.string().uuid().optional(),
    })
    .safeParse({
      itemId: formData.get("itemId"),
      topic: formData.get("topic"),
      caption: formData.get("caption"),
      hashtags: formData.get("hashtags") || undefined,
      imagePrompt: formData.get("imagePrompt") || undefined,
      format: formData.get("format"),
      when: formData.get("when") || undefined,
      socialAccountId: formData.get("socialAccountId") || undefined,
      mediaAssetId: formData.get("mediaAssetId") || undefined,
    });

  if (!parsed.success) return { error: "Check the strategy item fields." };

  let scheduledFor: string | undefined;
  if (parsed.data.when) {
    const { data: org } = await context.supabase
      .from("organizations")
      .select("timezone")
      .eq("id", context.session.organizationId)
      .single();
    const utc = zonedLocalToUtc(parsed.data.when, org?.timezone || "Europe/Istanbul");
    if (!utc) return { error: "Invalid schedule time." };
    scheduledFor = utc;
  }

  let platform: "facebook_page" | "instagram" | undefined;
  if (parsed.data.socialAccountId) {
    const { data: account } = await context.supabase
      .from("social_accounts")
      .select("provider")
      .eq("id", parsed.data.socialAccountId)
      .eq("organization_id", context.session.organizationId)
      .maybeSingle();
    if (!account) return { error: "Selected account is not in this workspace." };
    platform = account.provider;
  }

  const hashtags = (parsed.data.hashtags ?? "")
    .split(",")
    .map((h) => h.trim().replace(/^#/, ""))
    .filter(Boolean);

  const { error } = await context.supabase
    .from("strategy_items")
    .update({
      topic: parsed.data.topic,
      caption: parsed.data.caption,
      hashtags,
      image_prompt: parsed.data.imagePrompt ?? "",
      format: parsed.data.format,
      ...(scheduledFor ? { scheduled_for: scheduledFor } : {}),
      ...(parsed.data.socialAccountId ? { social_account_id: parsed.data.socialAccountId } : {}),
      ...(platform ? { platform } : {}),
      media_asset_id: parsed.data.mediaAssetId ?? null,
    })
    .eq("id", parsed.data.itemId)
    .eq("organization_id", context.session.organizationId);

  if (error) return { error: error.message };
  revalidatePath("/[locale]/assistant", "page");
  return { notice: "Strategy item updated." };
}

export async function generateStrategyItemImageAction(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot generate visuals." };
  const key = openAiKey();
  if (!key) return { error: "OPENAI_API_KEY is not configured." };

  const itemId = z.string().uuid().safeParse(formData.get("itemId"));
  if (!itemId.success) return { error: "Invalid strategy item." };

  const { data: item } = await context.supabase
    .from("strategy_items")
    .select("id, image_prompt, topic, platform, format")
    .eq("id", itemId.data)
    .eq("organization_id", context.session.organizationId)
    .maybeSingle();
  if (!item) return { error: "Strategy item not found." };

  const imageFormat = imageFormatForPostFormat(item.platform, item.format);
  const spec = formatSizes[imageFormat];
  const prompt = (item.image_prompt || item.topic).slice(0, 2000);

  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-image-1", prompt, size: spec.size }),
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
      kind: "strategy_image",
      model: "gpt-image-1",
      status: "failed",
      error: payload?.error?.message ?? "Image provider error",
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

  const { data: asset, error: assetError } = await context.supabase
    .from("media_assets")
    .insert({
      organization_id: context.session.organizationId,
      created_by: context.session.userId,
      storage_path: path,
      mime_type: "image/png",
      width: spec.width,
      height: spec.height,
      format: imageFormat,
      prompt,
      provider: "openai",
    })
    .select("id")
    .single();
  if (assetError || !asset) return { error: assetError?.message ?? "Asset could not be saved." };

  await context.supabase.from("ai_generations").insert({
    organization_id: context.session.organizationId,
    user_id: context.session.userId,
    kind: "strategy_image",
    model: "gpt-image-1",
    status: "succeeded",
  });

  await context.supabase
    .from("strategy_items")
    .update({ media_asset_id: asset.id })
    .eq("id", item.id)
    .eq("organization_id", context.session.organizationId);

  revalidatePath("/[locale]/assistant", "page");
  revalidatePath("/[locale]/images", "page");
  return { notice: "Creative generated and attached to this strategy item." };
}

export async function approveStrategyAction(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canApprove(context.session.role)) return { error: "Only owners, admins, or approvers can approve a strategy." };

  const parsed = z
    .object({
      strategyId: z.string().uuid(),
      decision: z.enum(["approved", "rejected"]),
    })
    .safeParse({
      strategyId: formData.get("strategyId"),
      decision: formData.get("decision"),
    });
  if (!parsed.success) return { error: "Invalid strategy decision." };

  const { data: strategy } = await context.supabase
    .from("marketing_strategies")
    .select("id, status")
    .eq("id", parsed.data.strategyId)
    .eq("organization_id", context.session.organizationId)
    .maybeSingle();
  if (!strategy) return { error: "Strategy not found." };
  if (strategy.status === "applied") return { error: "This strategy has already been applied." };

  if (parsed.data.decision === "rejected") {
    await context.supabase
      .from("marketing_strategies")
      .update({
        status: "rejected",
        approved_by: context.session.userId,
        approved_at: new Date().toISOString(),
      })
      .eq("id", strategy.id);
    revalidatePath("/[locale]/assistant", "page");
    return { notice: "Strategy marked as rejected." };
  }

  const { data: org } = await context.supabase
    .from("organizations")
    .select("auto_publish_approved")
    .eq("id", context.session.organizationId)
    .single();
  const autoQueue = org?.auto_publish_approved ?? true;

  const { data: items } = await context.supabase
    .from("strategy_items")
    .select("*")
    .eq("strategy_id", strategy.id)
    .eq("organization_id", context.session.organizationId)
    .neq("status", "rejected")
    .order("position", { ascending: true });

  let createdPosts = 0;
  let skippedQueueCount = 0;

  for (const item of items ?? []) {
    if (item.post_id) continue;
    const hashtagText = item.hashtags?.length ? `\n\n${item.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")}` : "";
    const fullBody = `${item.caption}${hashtagText}`.trim();

    const { data: draft } = await context.supabase
      .from("content_drafts")
      .insert({
        organization_id: context.session.organizationId,
        author_id: context.session.userId,
        title: item.topic.slice(0, 80),
        body: fullBody,
        language: "tr",
        platform: item.platform === "instagram" ? "instagram" : "facebook",
        hashtags: item.hashtags ?? [],
        status: "ready",
        source: "ai",
      })
      .select("id")
      .single();

    const canQueueMeta = Boolean(item.social_account_id) && (item.platform !== "instagram" || Boolean(item.media_asset_id));
    const postStatus = autoQueue && canQueueMeta ? "scheduled" : "approved";
    if (autoQueue && !canQueueMeta) {
      skippedQueueCount += 1;
    }

    const { data: post } = await context.supabase
      .from("posts")
      .insert({
        organization_id: context.session.organizationId,
        social_account_id: item.social_account_id,
        draft_id: draft?.id ?? null,
        body: fullBody,
        post_format: item.format,
        status: postStatus,
        scheduled_at: item.scheduled_for,
        created_by: context.session.userId,
        approved_by: context.session.userId,
      })
      .select("id")
      .single();

    if (post && item.media_asset_id) {
      await context.supabase.from("post_media").insert({
        post_id: post.id,
        media_asset_id: item.media_asset_id,
        position: 0,
      });
    }

    if (post && postStatus === "scheduled" && item.social_account_id) {
      await context.supabase.from("publish_jobs").insert({
        post_id: post.id,
        social_account_id: item.social_account_id,
        status: "queued",
        next_retry_at: item.scheduled_for,
      });
    }

    await context.supabase
      .from("strategy_items")
      .update({
        draft_id: draft?.id ?? null,
        post_id: post?.id ?? null,
        status: postStatus === "scheduled" ? "scheduled" : "approved",
      })
      .eq("id", item.id);

    if (post) createdPosts += 1;
  }

  await context.supabase
    .from("marketing_strategies")
    .update({
      status: "applied",
      approved_by: context.session.userId,
      approved_at: new Date().toISOString(),
    })
    .eq("id", strategy.id);

  await context.supabase.from("activity_events").insert({
    organization_id: context.session.organizationId,
    actor_id: context.session.userId,
    action: "strategy_approved",
    entity_type: "marketing_strategy",
    entity_id: strategy.id,
  });

  revalidatePath("/[locale]/assistant", "page");
  revalidatePath("/[locale]/calendar", "page");
  revalidatePath("/[locale]/studio", "page");
  revalidatePath("/[locale]/publishing", "page");

  return {
    notice:
      skippedQueueCount > 0
        ? `Strategy approved and ${createdPosts} posts created. ${skippedQueueCount} item(s) await a connected account or Instagram image before queueing.`
        : `Strategy approved. ${createdPosts} posts created and queued on the calendar.`,
  };
}
