"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/forms/state";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/crypto/tokens";
import { graphRequest } from "@/lib/meta/graph";
import { canEdit, canManage, workspaceContext } from "@/lib/workspace/access";

export async function syncInbox(_: FormState, _formData?: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot sync messages." };
  const admin = createAdminClient();
  if (!admin) return { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." };
  const { data: accounts } = await context.supabase
    .from("social_accounts")
    .select("id, provider, external_id")
    .eq("organization_id", context.session.organizationId)
    .eq("status", "connected");
  let imported = 0;
  const failures: string[] = [];
  for (const account of accounts ?? []) {
    const { data: secret } = await admin
      .from("social_account_secrets")
      .select("access_token_ciphertext")
      .eq("social_account_id", account.id)
      .maybeSingle();
    if (!secret) continue;
    let token = "";
    try {
      token = decryptSecret(secret.access_token_ciphertext);
    } catch {
      failures.push("Stored account token could not be decrypted.");
      continue;
    }
    const platform = account.provider === "instagram" ? "instagram" : "messenger";
    const result = await graphRequest<{
      data?: { id: string; updated_time?: string; participants?: { data?: { id?: string; name?: string }[] } }[];
    }>(`/${account.external_id}/conversations?platform=${platform}&fields=id,updated_time,participants`, token);
    if (!result.ok) {
      failures.push(result.message);
      continue;
    }
    for (const thread of result.data.data ?? []) {
      const other = thread.participants?.data?.find((p) => p.id && p.id !== account.external_id) ?? thread.participants?.data?.[0];
      const name = other?.name ?? null;
      const participantExternalId = other?.id && other.id !== account.external_id ? other.id : null;
      const { data: conversation } = await admin
        .from("conversations")
        .upsert(
          {
            organization_id: context.session.organizationId,
            social_account_id: account.id,
            external_thread_id: thread.id,
            channel: account.provider === "instagram" ? "instagram_dm" : "page_message",
            participant_name: name,
            participant_external_id: participantExternalId,
            last_message_at: thread.updated_time ?? new Date().toISOString(),
          },
          { onConflict: "organization_id,external_thread_id" },
        )
        .select("id")
        .single();
      if (!conversation) continue;
      const messages = await graphRequest<{
        data?: { id: string; message?: string; created_time?: string; from?: { id?: string; name?: string } }[];
      }>(`/${thread.id}/messages?fields=id,message,created_time,from`, token);
      if (!messages.ok) {
        failures.push(messages.message);
        continue;
      }
      for (const message of messages.data.data ?? []) {
        if (!message.message) continue;
        const direction = message.from?.id === account.external_id ? "outbound" : "inbound";
        const { error } = await admin.from("conversation_messages").insert({
          organization_id: context.session.organizationId,
          conversation_id: conversation.id,
          direction,
          body: message.message,
          external_message_id: message.id,
        });
        if (!error) imported += 1;
      }
    }
  }
  revalidatePath("/[locale]/inbox", "page");
  if (imported === 0 && failures.length > 0) return { error: failures[0] };
  return { notice: failures.length ? `Imported ${imported} messages. Some accounts returned: ${failures[0]}` : `Imported ${imported} messages.` };
}

export async function replyToConversation(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot reply." };
  const parsed = z
    .object({ conversationId: z.string().uuid(), body: z.string().trim().min(1).max(2000) })
    .safeParse({ conversationId: formData.get("conversationId"), body: formData.get("body") });
  if (!parsed.success) return { error: "Write a reply." };
  const { data: conversation } = await context.supabase
    .from("conversations")
    .select("id, external_thread_id, social_account_id, participant_external_id")
    .eq("id", parsed.data.conversationId)
    .eq("organization_id", context.session.organizationId)
    .maybeSingle();
  if (!conversation) return { error: "That conversation is not in this workspace." };

  const { data: account } = await context.supabase
    .from("social_accounts")
    .select("id, external_id")
    .eq("id", conversation.social_account_id)
    .maybeSingle();
  if (!account) return { error: "The connected social account was not found." };

  const recipientId = conversation.participant_external_id;
  if (!recipientId) {
    return { error: "Recipient ID is missing for this conversation. Sync from Meta again to refresh thread participants." };
  }

  const admin = createAdminClient();
  if (!admin) return { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." };
  const { data: secret } = await admin
    .from("social_account_secrets")
    .select("access_token_ciphertext")
    .eq("social_account_id", conversation.social_account_id)
    .maybeSingle();
  if (!secret) return { error: "This account has no stored token." };
  const token = decryptSecret(secret.access_token_ciphertext);
  const sent = await graphRequest<{ message_id?: string }>(`/${account.external_id}/messages`, token, {
    method: "POST",
    body: new URLSearchParams({
      recipient: JSON.stringify({ id: recipientId }),
      message: JSON.stringify({ text: parsed.data.body }),
      messaging_type: "RESPONSE",
    }),
  });
  if (!sent.ok || !sent.data.message_id) {
    return { error: sent.ok ? "Meta did not return a message id." : sent.message };
  }
  await admin.from("conversation_messages").insert({
    organization_id: context.session.organizationId,
    conversation_id: conversation.id,
    direction: "outbound",
    body: parsed.data.body,
    external_message_id: sent.data.message_id,
  });
  await admin.from("conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conversation.id);
  revalidatePath("/[locale]/inbox", "page");
  return { notice: "Meta accepted the reply." };
}

export async function updateConversationStatus(formData: FormData) {
  const context = await workspaceContext();
  if (!context.ok || !canEdit(context.session.role)) return;
  const parsed = z
    .object({
      conversationId: z.string().uuid(),
      status: z.enum(["open", "pending", "closed"]),
    })
    .safeParse({ conversationId: formData.get("conversationId"), status: formData.get("status") });
  if (!parsed.success) return;
  await context.supabase
    .from("conversations")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.conversationId)
    .eq("organization_id", context.session.organizationId);
  revalidatePath("/[locale]/inbox", "page");
}

export async function saveAutomationRule(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canManage(context.session.role)) return { error: "Only owners and admins can edit automation." };
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(80),
      trigger: z.enum(["keyword_comment", "keyword_dm"]),
      keywords: z.string().trim().min(2).max(300),
      reply: z.string().trim().min(1).max(1000),
      accountId: z.string().uuid().optional(),
      privateReply: z.boolean(),
      captureLead: z.boolean(),
    })
    .safeParse({
      name: formData.get("name"),
      trigger: formData.get("trigger"),
      keywords: formData.get("keywords"),
      reply: formData.get("reply"),
      accountId: formData.get("accountId") || undefined,
      privateReply: formData.get("privateReply") === "on",
      captureLead: formData.get("captureLead") === "on",
    });
  if (!parsed.success) return { error: "Check the rule name, keywords, and reply." };
  if (parsed.data.privateReply && parsed.data.trigger !== "keyword_comment") {
    return { error: "A private reply can only be attached to a comment keyword rule, and Meta must allow it for that comment." };
  }
  const { error } = await context.supabase.from("automation_rules").insert({
    organization_id: context.session.organizationId,
    social_account_id: parsed.data.accountId ?? null,
    name: parsed.data.name,
    trigger_kind: parsed.data.trigger,
    keywords: parsed.data.keywords.split(",").map((keyword) => keyword.trim()).filter(Boolean),
    reply_text: parsed.data.reply,
    send_private_reply: parsed.data.privateReply,
    capture_lead: parsed.data.captureLead,
    enabled: true,
    created_by: context.session.userId,
  });
  revalidatePath("/[locale]/automation", "page");
  return error ? { error: error.message } : { notice: "The rule is saved. It runs when a verified Meta webhook matches a keyword." };
}

export async function toggleAutomationRule(formData: FormData) {
  const context = await workspaceContext();
  if (!context.ok || !canManage(context.session.role)) return;
  const parsed = z
    .object({ ruleId: z.string().uuid(), enabled: z.enum(["true", "false"]) })
    .safeParse({ ruleId: formData.get("ruleId"), enabled: formData.get("enabled") });
  if (!parsed.success) return;
  await context.supabase
    .from("automation_rules")
    .update({ enabled: parsed.data.enabled === "true" })
    .eq("id", parsed.data.ruleId)
    .eq("organization_id", context.session.organizationId);
  revalidatePath("/[locale]/automation", "page");
}

export async function deleteAutomationRule(formData: FormData) {
  const context = await workspaceContext();
  if (!context.ok || !canManage(context.session.role)) return;
  const ruleId = z.string().uuid().safeParse(formData.get("ruleId"));
  if (!ruleId.success) return;
  await context.supabase
    .from("automation_rules")
    .delete()
    .eq("id", ruleId.data)
    .eq("organization_id", context.session.organizationId);
  revalidatePath("/[locale]/automation", "page");
}
