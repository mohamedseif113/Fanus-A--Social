"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/forms/state";
import { generateCopy } from "@/lib/ai/text";
import { generationLanguages, generationLengths, generationPlatforms, generationTasks, generationTones } from "@/lib/ai/prompts";
import { openAiKey } from "@/lib/ai/config";
import { zonedLocalToUtc } from "@/lib/time/zoned";
import { canApprove, canEdit, workspaceContext } from "@/lib/workspace/access";
import { resolveScheduleStatus, validateScheduleTarget } from "./scheduling-rules";
import type { BrandProfile } from "@/types/database";

const draftSchema = z.object({
  task: z.enum(generationTasks),
  language: z.enum(generationLanguages),
  tone: z.enum(generationTones),
  platform: z.enum(generationPlatforms),
  length: z.enum(generationLengths),
  brief: z.string().trim().min(3).max(2000),
  sourceText: z.string().trim().max(4000).optional(),
});

export async function generateDraftAction(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot generate content." };
  const parsed = draftSchema.safeParse({
    task: formData.get("task"),
    language: formData.get("language"),
    tone: formData.get("tone"),
    platform: formData.get("platform"),
    length: formData.get("length"),
    brief: formData.get("brief"),
    sourceText: formData.get("sourceText") || undefined,
  });
  if (!parsed.success) return { error: "Check the brief and the selected options." };

  const { data: org } = await context.supabase
    .from("organizations")
    .select("name, brand_profile")
    .eq("id", context.session.organizationId)
    .maybeSingle();
  const brand = (org?.brand_profile ?? {}) as BrandProfile;
  const brandContext = [
    brand.companyName || org?.name ? `Company: ${brand.companyName || org?.name}` : "",
    brand.sector ? `Sector: ${brand.sector}` : "",
    brand.brandVoice ? `Voice: ${brand.brandVoice}` : "",
    brand.targetAudience ? `Audience: ${brand.targetAudience}` : "",
  ]
    .filter(Boolean)
    .join(" | ");

  const result = await generateCopy(context.session, {
    ...parsed.data,
    brandContext: brandContext || undefined,
  });
  if (!result.ok) return { error: result.error };
  const hashtags = result.content.hashtags.map((tag) => tag.replace(/^#/, ""));
  const { error } = await context.supabase.from("content_drafts").insert({
    organization_id: context.session.organizationId,
    author_id: context.session.userId,
    title: parsed.data.brief.slice(0, 80),
    body: result.content.caption,
    language: parsed.data.language,
    tone: parsed.data.tone,
    platform: parsed.data.platform,
    hashtags,
    source: "ai",
    status: "draft",
  });
  if (error) return { error: error.message };
  revalidatePath("/[locale]/studio", "page");
  return {
    notice: "The draft was saved from the provider response.",
    caption: result.content.caption,
    ideas: result.content.ideas,
    hashtags,
    alternative: result.content.alternative,
  };
}

export async function saveManualDraft(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot edit drafts." };
  const parsed = z
    .object({
      draftId: z.string().uuid().optional(),
      title: z.string().trim().max(120).optional(),
      body: z.string().trim().min(1).max(8000),
      language: z.enum(generationLanguages).default("tr"),
      platform: z.enum(generationPlatforms).default("generic"),
      hashtags: z.string().trim().max(500).optional(),
    })
    .safeParse({
      draftId: formData.get("draftId") || undefined,
      title: formData.get("title") || undefined,
      body: formData.get("body"),
      language: formData.get("language") || "tr",
      platform: formData.get("platform") || "generic",
      hashtags: formData.get("hashtags") || undefined,
    });
  if (!parsed.success) return { error: "The draft text is empty or invalid." };

  const hashtags = (parsed.data.hashtags ?? "")
    .split(",")
    .map((h) => h.trim().replace(/^#/, ""))
    .filter(Boolean);

  if (parsed.data.draftId) {
    const { error } = await context.supabase
      .from("content_drafts")
      .update({
        title: parsed.data.title ?? null,
        body: parsed.data.body,
        language: parsed.data.language,
        platform: parsed.data.platform,
        hashtags,
      })
      .eq("id", parsed.data.draftId)
      .eq("organization_id", context.session.organizationId);
    revalidatePath("/[locale]/studio", "page");
    return error ? { error: error.message } : { notice: "Draft updated." };
  }
  const { error } = await context.supabase.from("content_drafts").insert({
    organization_id: context.session.organizationId,
    author_id: context.session.userId,
    title: parsed.data.title ?? null,
    body: parsed.data.body,
    language: parsed.data.language,
    platform: parsed.data.platform,
    hashtags,
    source: "manual",
  });
  revalidatePath("/[locale]/studio", "page");
  return error ? { error: error.message } : { notice: "Draft saved." };
}

export async function deleteDraft(formData: FormData) {
  const context = await workspaceContext();
  if (!context.ok || !canEdit(context.session.role)) return;
  const draftId = z.string().uuid().safeParse(formData.get("draftId"));
  if (!draftId.success) return;
  await context.supabase
    .from("content_drafts")
    .delete()
    .eq("id", draftId.data)
    .eq("organization_id", context.session.organizationId);
  revalidatePath("/[locale]/studio", "page");
}

export async function duplicateDraft(formData: FormData) {
  const context = await workspaceContext();
  if (!context.ok || !canEdit(context.session.role)) return;
  const draftId = z.string().uuid().safeParse(formData.get("draftId"));
  if (!draftId.success) return;
  const { data } = await context.supabase
    .from("content_drafts")
    .select("title, body, language, tone, hashtags, platform")
    .eq("id", draftId.data)
    .eq("organization_id", context.session.organizationId)
    .maybeSingle();
  if (!data) return;
  await context.supabase.from("content_drafts").insert({
    organization_id: context.session.organizationId,
    author_id: context.session.userId,
    title: data.title,
    body: data.body,
    language: data.language,
    tone: data.tone,
    hashtags: data.hashtags,
    platform: data.platform,
    source: "manual",
  });
  revalidatePath("/[locale]/studio", "page");
}

export async function scheduleDraft(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot schedule posts." };
  const parsed = z
    .object({
      draftId: z.string().uuid(),
      accountId: z.string().uuid(),
      mediaAssetId: z.string().uuid().optional(),
      postFormat: z.enum(["feed", "story", "reel", "carousel"]).default("feed"),
      when: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
      approval: z.enum(["schedule", "request"]),
    })
    .safeParse({
      draftId: formData.get("draftId"),
      accountId: formData.get("accountId"),
      mediaAssetId: formData.get("mediaAssetId") || undefined,
      postFormat: formData.get("postFormat") || "feed",
      when: formData.get("when"),
      approval: formData.get("approval"),
    });
  if (!parsed.success) return { error: "Choose a draft, an account, and a time." };

  const { data: organization } = await context.supabase
    .from("organizations")
    .select("timezone, require_approval")
    .eq("id", context.session.organizationId)
    .single();
  const scheduledAt = zonedLocalToUtc(parsed.data.when, organization?.timezone || "Europe/Istanbul");
  if (!scheduledAt) return { error: "The schedule time is invalid." };

  const [{ data: draft }, { data: account }] = await Promise.all([
    context.supabase
      .from("content_drafts")
      .select("body, hashtags")
      .eq("id", parsed.data.draftId)
      .eq("organization_id", context.session.organizationId)
      .maybeSingle(),
    context.supabase
      .from("social_accounts")
      .select("id, provider")
      .eq("id", parsed.data.accountId)
      .eq("organization_id", context.session.organizationId)
      .eq("status", "connected")
      .maybeSingle(),
  ]);
  if (!draft || !account) return { error: "The draft or account is not in this workspace." };

  if (parsed.data.mediaAssetId) {
    const { data: asset } = await context.supabase
      .from("media_assets")
      .select("id")
      .eq("id", parsed.data.mediaAssetId)
      .eq("organization_id", context.session.organizationId)
      .maybeSingle();
    if (!asset) return { error: "The selected media asset is not in this workspace." };
  }

  const targetCheck = validateScheduleTarget({
    provider: account.provider,
    postFormat: parsed.data.postFormat,
    hasMedia: Boolean(parsed.data.mediaAssetId),
  });
  if (!targetCheck.ok) {
    return { error: targetCheck.error };
  }

  const status = resolveScheduleStatus({
    requestedApproval: parsed.data.approval,
    requireApproval: organization?.require_approval ?? true,
    canApproveRole: canApprove(context.session.role),
  });

  const hashtagsText = draft.hashtags?.length
    ? `\n\n${draft.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")}`
    : "";
  const bodyWithTags = draft.body.includes("#") ? draft.body : `${draft.body}${hashtagsText}`.trim();

  const { data: post, error } = await context.supabase
    .from("posts")
    .insert({
      organization_id: context.session.organizationId,
      social_account_id: account.id,
      draft_id: parsed.data.draftId,
      body: bodyWithTags,
      post_format: parsed.data.postFormat,
      status,
      scheduled_at: scheduledAt,
      created_by: context.session.userId,
      approved_by: status === "scheduled" && canApprove(context.session.role) ? context.session.userId : null,
    })
    .select("id")
    .single();
  if (error || !post) return { error: error?.message ?? "The post could not be scheduled." };

  if (parsed.data.mediaAssetId) {
    await context.supabase.from("post_media").insert({
      post_id: post.id,
      media_asset_id: parsed.data.mediaAssetId,
      position: 0,
    });
  }

  if (status === "scheduled") {
    const { error: jobError } = await context.supabase.from("publish_jobs").insert({
      post_id: post.id,
      social_account_id: account.id,
      status: "queued",
      next_retry_at: scheduledAt,
    });
    if (jobError) return { error: jobError.message };
  }

  revalidatePath("/[locale]/calendar", "page");
  revalidatePath("/[locale]/publishing", "page");
  return {
    notice:
      status === "scheduled"
        ? "The post is queued for the publishing worker."
        : "The post is waiting for approval (workspace requires approval before publishing).",
  };
}

export async function reviewPost(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canApprove(context.session.role)) return { error: "This role cannot approve posts." };
  const parsed = z
    .object({ postId: z.string().uuid(), decision: z.enum(["approved", "rejected"]) })
    .safeParse({ postId: formData.get("postId"), decision: formData.get("decision") });
  if (!parsed.success) return { error: "The review is invalid." };

  const { data: org } = await context.supabase
    .from("organizations")
    .select("auto_publish_approved")
    .eq("id", context.session.organizationId)
    .single();

  const nextStatus =
    parsed.data.decision === "rejected"
      ? "rejected"
      : org?.auto_publish_approved !== false
        ? "scheduled"
        : "approved";

  const { data: post, error } = await context.supabase
    .from("posts")
    .update({ status: nextStatus, approved_by: context.session.userId })
    .eq("id", parsed.data.postId)
    .eq("organization_id", context.session.organizationId)
    .eq("status", "pending_approval")
    .select("id, social_account_id, scheduled_at")
    .maybeSingle();
  if (error || !post) return { error: error?.message ?? "The post is not waiting for approval." };

  if (nextStatus === "scheduled" && post.social_account_id && post.scheduled_at) {
    const { error: jobError } = await context.supabase.from("publish_jobs").insert({
      post_id: post.id,
      social_account_id: post.social_account_id,
      status: "queued",
      next_retry_at: post.scheduled_at,
    });
    if (jobError) return { error: jobError.message };
  }

  revalidatePath("/[locale]/calendar", "page");
  revalidatePath("/[locale]/publishing", "page");
  return {
    notice:
      nextStatus === "scheduled"
        ? "Approved and queued for publishing."
        : nextStatus === "approved"
          ? "Approved. Queue it from the calendar when ready."
          : "Rejected.",
  };
}

export async function queueApprovedPost(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role) && !canApprove(context.session.role)) {
    return { error: "This role cannot queue posts." };
  }
  const postId = z.string().uuid().safeParse(formData.get("postId"));
  if (!postId.success) return { error: "Invalid post." };

  const { data: post } = await context.supabase
    .from("posts")
    .select("id, social_account_id, scheduled_at, status")
    .eq("id", postId.data)
    .eq("organization_id", context.session.organizationId)
    .eq("status", "approved")
    .maybeSingle();
  if (!post || !post.social_account_id || !post.scheduled_at) {
    return { error: "Only approved posts with an account and schedule time can be queued." };
  }

  const { error: updateErr } = await context.supabase
    .from("posts")
    .update({ status: "scheduled" })
    .eq("id", post.id);
  if (updateErr) return { error: updateErr.message };

  const { error: jobError } = await context.supabase.from("publish_jobs").insert({
    post_id: post.id,
    social_account_id: post.social_account_id,
    status: "queued",
    next_retry_at: post.scheduled_at,
  });
  if (jobError) return { error: jobError.message };
  revalidatePath("/[locale]/calendar", "page");
  revalidatePath("/[locale]/publishing", "page");
  return { notice: "Queued for publishing." };
}

export async function updateScheduledPost(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot edit scheduled posts." };

  const parsed = z
    .object({
      postId: z.string().uuid(),
      body: z.string().trim().min(1).max(8000),
      when: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
    })
    .safeParse({
      postId: formData.get("postId"),
      body: formData.get("body"),
      when: formData.get("when"),
    });
  if (!parsed.success) return { error: "Check post text and schedule time." };

  const { data: org } = await context.supabase
    .from("organizations")
    .select("timezone")
    .eq("id", context.session.organizationId)
    .single();
  const scheduledAt = zonedLocalToUtc(parsed.data.when, org?.timezone || "Europe/Istanbul");
  if (!scheduledAt) return { error: "The schedule time is invalid." };

  const { data: post } = await context.supabase
    .from("posts")
    .select("id, status")
    .eq("id", parsed.data.postId)
    .eq("organization_id", context.session.organizationId)
    .in("status", ["draft", "pending_approval", "approved", "scheduled"])
    .maybeSingle();
  if (!post) return { error: "This post can no longer be edited." };

  const { error } = await context.supabase
    .from("posts")
    .update({ body: parsed.data.body, scheduled_at: scheduledAt })
    .eq("id", post.id);
  if (error) return { error: error.message };

  await context.supabase
    .from("publish_jobs")
    .update({ next_retry_at: scheduledAt })
    .eq("post_id", post.id)
    .eq("status", "queued");

  revalidatePath("/[locale]/calendar", "page");
  return { notice: "Post updated." };
}

export async function cancelScheduledPost(formData: FormData) {
  const context = await workspaceContext();
  if (!context.ok || !canEdit(context.session.role)) return;
  const postId = z.string().uuid().safeParse(formData.get("postId"));
  if (!postId.success) return;

  await context.supabase
    .from("publish_jobs")
    .update({ status: "failed", last_error: "Cancelled by user", finished_at: new Date().toISOString() })
    .eq("post_id", postId.data)
    .eq("status", "queued");

  await context.supabase
    .from("posts")
    .delete()
    .eq("id", postId.data)
    .eq("organization_id", context.session.organizationId)
    .in("status", ["draft", "rejected", "failed"]);

  // If post was pending_approval/approved/scheduled, mark rejected (or delete if draft)
  await context.supabase
    .from("posts")
    .update({ status: "draft", scheduled_at: null })
    .eq("id", postId.data)
    .eq("organization_id", context.session.organizationId)
    .in("status", ["pending_approval", "approved", "scheduled"]);

  revalidatePath("/[locale]/calendar", "page");
  revalidatePath("/[locale]/publishing", "page");
}

export async function providerConfigured() {
  return Boolean(openAiKey());
}
