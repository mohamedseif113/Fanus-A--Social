import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret, encryptionReady } from "@/lib/crypto/tokens";
import { publishToMeta } from "@/lib/meta/publish";
import { acceptedPublication, nextRetryDelayMs, shouldRetry } from "./decision";
import type { PostFormat } from "@/types/database";

export async function runDuePublishJobs(organizationId?: string) {
  const admin = createAdminClient();
  if (!admin) return { ok: false as const, error: "SUPABASE_SERVICE_ROLE_KEY is not configured.", processed: 0 };
  if (!encryptionReady()) return { ok: false as const, error: "TOKEN_ENCRYPTION_KEY is not configured.", processed: 0 };

  const now = new Date().toISOString();
  const { data: jobs, error } = await admin
    .from("publish_jobs")
    .select("id, post_id, social_account_id, attempt_count, max_attempts")
    .eq("status", "queued")
    .lte("next_retry_at", now)
    .limit(8);
  if (error) return { ok: false as const, error: error.message, processed: 0 };

  let processed = 0;
  for (const job of jobs ?? []) {
    if (organizationId) {
      const { data: postScope } = await admin
        .from("posts")
        .select("organization_id")
        .eq("id", job.post_id)
        .maybeSingle();
      if (postScope?.organization_id !== organizationId) continue;
    }

    const { data: claimed } = await admin
      .from("publish_jobs")
      .update({ status: "running", started_at: now, attempt_count: job.attempt_count + 1 })
      .eq("id", job.id)
      .eq("status", "queued")
      .select("id");
    if (!claimed?.length) continue;
    processed += 1;
    await executeJob(admin, job.id, job.post_id, job.social_account_id, job.attempt_count + 1, job.max_attempts);
  }
  return { ok: true as const, processed };
}

async function executeJob(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  jobId: string,
  postId: string,
  accountId: string,
  attemptCount: number,
  maxAttempts: number,
) {
  const { data: post } = await admin
    .from("posts")
    .select("id, organization_id, body, status, post_format, external_post_id, approved_by")
    .eq("id", postId)
    .maybeSingle();
  const { data: account } = await admin
    .from("social_accounts")
    .select("id, name, provider, external_id, status")
    .eq("id", accountId)
    .maybeSingle();
  const { data: secret } = await admin
    .from("social_account_secrets")
    .select("access_token_ciphertext")
    .eq("social_account_id", accountId)
    .maybeSingle();

  if (!post || !account || account.status !== "connected" || !secret) {
    await failJob(admin, jobId, postId, post?.organization_id ?? null, attemptCount, maxAttempts, {
      ok: false,
      transient: false,
      error: "The account, token, or post is not available for publishing.",
    });
    return;
  }

  if (post.external_post_id) {
    await admin.from("posts").update({ status: "published", published_at: new Date().toISOString() }).eq("id", postId);
    await admin.from("publish_jobs").update({ status: "succeeded", finished_at: new Date().toISOString(), last_error: null }).eq("id", jobId);
    return;
  }

  if (post.status === "pending_approval" || post.status === "rejected" || post.status === "draft") {
    await failJob(admin, jobId, postId, post.organization_id, attemptCount, maxAttempts, {
      ok: false,
      transient: false,
      error: "Unapproved or draft content cannot be published.",
    });
    return;
  }

  const { data: org } = await admin
    .from("organizations")
    .select("require_approval")
    .eq("id", post.organization_id)
    .maybeSingle();
  if (org?.require_approval !== false && !post.approved_by) {
    await failJob(admin, jobId, postId, post.organization_id, attemptCount, maxAttempts, {
      ok: false,
      transient: false,
      error: "Workspace requires approval before publishing.",
    });
    return;
  }

  const { data: mediaRows } = await admin
    .from("post_media")
    .select("media_asset_id")
    .eq("post_id", postId)
    .order("position", { ascending: true })
    .limit(1);
  let imageUrl: string | null = null;
  const mediaId = mediaRows?.[0]?.media_asset_id;
  if (mediaId) {
    const { data: asset } = await admin.from("media_assets").select("storage_path").eq("id", mediaId).maybeSingle();
    if (asset?.storage_path) {
      const signed = await admin.storage.from("media").createSignedUrl(asset.storage_path, 60 * 30);
      imageUrl = signed.data?.signedUrl ?? null;
    }
  }

  let token = "";
  try {
    token = decryptSecret(secret.access_token_ciphertext);
  } catch {
    await failJob(admin, jobId, postId, post.organization_id, attemptCount, maxAttempts, {
      ok: false,
      transient: false,
      error: "The stored token could not be decrypted.",
    });
    return;
  }

  await admin.from("posts").update({ status: "publishing" }).eq("id", postId);

  const attempt = await publishToMeta({
    provider: account.provider,
    externalId: account.external_id,
    token,
    body: post.body,
    imageUrl,
    postFormat: (post.post_format ?? "feed") as PostFormat,
  });
  await admin.from("publish_job_steps").insert({
    job_id: jobId,
    step: "publish",
    status: acceptedPublication(attempt) ? "succeeded" : "failed",
    provider_ref: attempt.externalId ?? null,
    error: attempt.error ?? null,
  });

  if (!acceptedPublication(attempt) || !attempt.externalId) {
    await failJob(admin, jobId, postId, post.organization_id, attemptCount, maxAttempts, attempt);
    return;
  }

  const publishedAt = new Date().toISOString();
  const { error: publishError } = await admin
    .from("posts")
    .update({ status: "published", external_post_id: attempt.externalId, published_at: publishedAt, failure_reason: null, failure_code: null })
    .eq("id", postId);
  if (publishError) {
    await admin.from("publish_jobs").update({
      status: "failed",
      finished_at: publishedAt,
      last_error: publishError.message,
    }).eq("id", jobId);
    return;
  }
  await admin.from("publish_jobs").update({ status: "succeeded", finished_at: publishedAt, last_error: null }).eq("id", jobId);
  await admin.from("activity_events").insert({
    organization_id: post.organization_id,
    action: "post_published",
    entity_type: "post",
    entity_id: postId,
  });
}

async function failJob(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  jobId: string,
  postId: string,
  organizationId: string | null,
  attemptCount: number,
  maxAttempts: number,
  attempt: { ok: boolean; transient?: boolean; error?: string; externalId?: string },
) {
  const retry = shouldRetry(attempt, attemptCount, maxAttempts);
  const finishedAt = new Date().toISOString();
  const reason = attempt.error ?? "Publishing failed.";
  await admin.from("posts").update({
    status: retry ? "scheduled" : "failed",
    failure_reason: reason,
    failure_code: retry ? "retry" : "permanent",
  }).eq("id", postId);
  await admin.from("publish_jobs").update({
    status: retry ? "queued" : "failed",
    next_retry_at: retry ? new Date(Date.now() + nextRetryDelayMs(attemptCount)).toISOString() : finishedAt,
    last_error: reason,
    finished_at: retry ? null : finishedAt,
  }).eq("id", jobId);

  if (!retry && organizationId) {
    await admin.from("workspace_notifications").insert({
      organization_id: organizationId,
      kind: "publish_failed",
      title: "Post publishing failed",
      body: reason,
      entity_type: "post",
      entity_id: postId,
    });
    await admin.from("activity_events").insert({
      organization_id: organizationId,
      action: "publish_failed",
      entity_type: "post",
      entity_id: postId,
    });
  }
}
