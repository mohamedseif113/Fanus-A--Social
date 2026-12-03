"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/forms/state";
import { canEdit, canManage, workspaceContext } from "@/lib/workspace/access";
import { runDuePublishJobs } from "./worker";

export async function retryPublishJob(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot retry publishing." };
  const jobId = z.string().uuid().safeParse(formData.get("jobId"));
  if (!jobId.success) return { error: "The job is invalid." };
  const { data: job } = await context.supabase.from("publish_jobs").select("id, post_id, status").eq("id", jobId.data).maybeSingle();
  if (!job || job.status !== "failed") return { error: "Only a failed job can be retried." };
  const { data: post } = await context.supabase
    .from("posts")
    .select("id, external_post_id")
    .eq("id", job.post_id)
    .eq("organization_id", context.session.organizationId)
    .maybeSingle();
  if (!post) return { error: "The post is not in this workspace." };
  if (post.external_post_id) return { error: "This post already has an external id and will not be sent again." };
  const { error } = await context.supabase
    .from("publish_jobs")
    .update({
      status: "queued",
      next_retry_at: new Date().toISOString(),
      last_error: null,
      finished_at: null,
    })
    .eq("id", job.id)
    .eq("status", "failed");
  if (error) return { error: error.message };
  await context.supabase.from("posts").update({ status: "scheduled", failure_reason: null }).eq("id", post.id);
  revalidatePath("/[locale]/publishing", "page");
  return { notice: "The job is queued again. It stays failed until the worker receives an external post id." };
}

export async function runDueJobsAction(_: FormState, _formData?: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canManage(context.session.role)) return { error: "Only owners and admins can run the worker manually." };
  const result = await runDuePublishJobs(context.session.organizationId);
  revalidatePath("/[locale]/publishing", "page");
  revalidatePath("/[locale]/calendar", "page");
  if (!result.ok) return { error: result.error };
  return { notice: `Processed ${result.processed} due job(s).` };
}

export async function markNotificationRead(formData: FormData) {
  const context = await workspaceContext();
  if (!context.ok) return;
  const notificationId = z.string().uuid().safeParse(formData.get("notificationId"));
  if (!notificationId.success) return;
  await context.supabase
    .from("workspace_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId.data)
    .eq("organization_id", context.session.organizationId);
  revalidatePath("/[locale]/publishing", "page");
}
