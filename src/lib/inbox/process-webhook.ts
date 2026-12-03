import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/crypto/tokens";
import { graphRequest } from "@/lib/meta/graph";
import { collectWebhookEvents } from "./webhook-parser";

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

export async function processMetaWebhook(admin: Admin, payload: unknown) {
  for (const event of collectWebhookEvents(payload)) {
    const { data: account } = await admin
      .from("social_accounts")
      .select("id, organization_id, external_id, provider")
      .eq("external_id", event.pageId)
      .eq("status", "connected")
      .maybeSingle();
    if (!account) continue;

    // Persist incoming comments and DMs into Inbox tables without failing automation.
    if (event.kind === "keyword_comment" && event.commentId) {
      await admin
        .from("social_comments")
        .upsert(
          {
            organization_id: account.organization_id,
            social_account_id: account.id,
            external_comment_id: event.commentId,
            author_name: event.authorName ?? null,
            body: event.text,
          },
          { onConflict: "organization_id,external_comment_id", ignoreDuplicates: true },
        );
    } else if (event.kind === "keyword_dm" && event.senderId) {
      const externalThreadId = `${account.external_id}:${event.senderId}`;
      const { data: conversation } = await admin
        .from("conversations")
        .upsert(
          {
            organization_id: account.organization_id,
            social_account_id: account.id,
            external_thread_id: externalThreadId,
            channel: account.provider === "instagram" ? "instagram_dm" : "page_message",
            participant_name: event.authorName ?? null,
            participant_external_id: event.senderId,
            last_message_at: event.createdAt ?? new Date().toISOString(),
          },
          { onConflict: "organization_id,external_thread_id" },
        )
        .select("id")
        .maybeSingle();
      if (conversation) {
        await admin.from("conversation_messages").insert({
          organization_id: account.organization_id,
          conversation_id: conversation.id,
          direction: "inbound",
          body: event.text,
          external_message_id: event.externalId,
        });
      }
    }

    const { data: rules } = await admin
      .from("automation_rules")
      .select("id, keywords, reply_text, send_private_reply, capture_lead, trigger_kind, social_account_id")
      .eq("organization_id", account.organization_id)
      .eq("enabled", true)
      .eq("trigger_kind", event.kind);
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
      continue;
    }

    for (const rule of rules ?? []) {
      if (rule.social_account_id && rule.social_account_id !== account.id) continue;
      const matched = rule.keywords.some((keyword) => keyword && event.text.toLowerCase().includes(keyword.toLowerCase()));
      if (!matched) continue;
      const { error: existing } = await admin.from("automation_executions").insert({
        organization_id: account.organization_id,
        rule_id: rule.id,
        source_external_id: event.externalId,
        status: "failed",
        error: "pending",
      });
      if (existing) continue;
      let errorMessage: string | null = null;
      if (event.kind === "keyword_comment" && event.commentId) {
        const path = rule.send_private_reply ? `/${event.commentId}/private_replies` : `/${event.commentId}/comments`;
        const sent = await graphRequest(path, token, { method: "POST", body: new URLSearchParams({ message: rule.reply_text }) });
        if (!sent.ok) errorMessage = sent.message;
      } else if (event.senderId) {
        const sent = await graphRequest(`/${account.external_id}/messages`, token, {
          method: "POST",
          body: new URLSearchParams({
            recipient: JSON.stringify({ id: event.senderId }),
            message: JSON.stringify({ text: rule.reply_text }),
            messaging_type: "RESPONSE",
          }),
        });
        if (!sent.ok) errorMessage = sent.message;
      } else {
        errorMessage = "Meta did not include a recipient for this event.";
      }
      await admin
        .from("automation_executions")
        .update({ status: errorMessage ? "failed" : "succeeded", error: errorMessage })
        .eq("rule_id", rule.id)
        .eq("source_external_id", event.externalId);
      if (!errorMessage && rule.capture_lead) {
        await admin.from("leads").insert({
          organization_id: account.organization_id,
          name: event.authorName ?? null,
          source: event.kind,
          note: event.text.slice(0, 500),
        });
      }
    }
  }
}
