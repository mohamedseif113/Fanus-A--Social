"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/forms/state";
import { decryptSecret, encryptSecret, encryptionReady } from "@/lib/crypto/tokens";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, workspaceContext } from "@/lib/workspace/access";
import { remainingAccountCapacity } from "./slots";

type HandoffPage = {
  id: string;
  name: string;
  accessToken: string;
  instagram: { id: string; username: string | null; name: string } | null;
};

type Handoff = {
  userToken: string;
  userTokenExpiresAt: string | null;
  pages: HandoffPage[];
};

const selectionSchema = z.object({
  handoffId: z.string().uuid(),
  targets: z.array(z.string().min(3).max(80)).min(1).max(25),
});

export async function connectSelectedAccounts(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canManage(context.session.role)) return { error: "Only owners and admins can connect accounts." };
  if (!encryptionReady()) return { error: "TOKEN_ENCRYPTION_KEY is not configured." };
  const admin = createAdminClient();
  if (!admin) return { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." };

  const parsed = selectionSchema.safeParse({
    handoffId: formData.get("handoffId"),
    targets: formData.getAll("target"),
  });
  if (!parsed.success) return { error: "Choose at least one discovered account." };

  const { data: handoff } = await context.supabase
    .from("oauth_handoffs")
    .select("id, payload_ciphertext, expires_at")
    .eq("id", parsed.data.handoffId)
    .eq("user_id", context.session.userId)
    .maybeSingle();
  if (!handoff || new Date(handoff.expires_at).getTime() < Date.now()) {
    return { error: "The Meta authorization expired. Start the connection again." };
  }

  const payload = JSON.parse(decryptSecret(handoff.payload_ciphertext)) as Handoff;
  const { data: org } = await context.supabase
    .from("organizations")
    .select("max_social_accounts")
    .eq("id", context.session.organizationId)
    .maybeSingle();
  const maxAccounts = org?.max_social_accounts ?? 3;

  const { data: existingAccounts } = await context.supabase
    .from("social_accounts")
    .select("provider, external_id, slot_index")
    .eq("organization_id", context.session.organizationId)
    .eq("status", "connected");

  const selectedKeys = parsed.data.targets.map((target) => {
    const [kind, externalId] = target.split(":");
    const provider = kind === "ig" ? "instagram" : "facebook_page";
    return `${provider}:${externalId}`;
  });
  const existingKeys = (existingAccounts ?? []).map((item) => `${item.provider}:${item.external_id}`);
  const capacity = remainingAccountCapacity({
    maxAccounts,
    existingConnectedKeys: existingKeys,
    selectedKeys,
  });

  if (!capacity.allowed) {
    return {
      error: `This workspace allows up to ${capacity.maxAccounts} connected social accounts (configured in Settings). Currently ${capacity.currentCount} connected.`,
    };
  }

  const usedSlots = new Set((existingAccounts ?? []).map((a) => a.slot_index).filter((s): s is number => typeof s === "number"));
  const nextFreeSlot = () => {
    for (let i = 1; i <= maxAccounts; i += 1) {
      if (!usedSlots.has(i)) {
        usedSlots.add(i);
        return i;
      }
    }
    return null;
  };

  for (const target of parsed.data.targets) {
    const [kind, externalId] = target.split(":");
    const page = payload.pages.find((item) => item.id === externalId || item.instagram?.id === externalId);
    if (!page) return { error: "One selected account was not part of this authorization." };
    const provider = kind === "ig" ? "instagram" : "facebook_page";
    const name = provider === "instagram" ? page.instagram?.name ?? page.name : page.name;
    const username = provider === "instagram" ? page.instagram?.username ?? null : null;
    const { data: existingRow } = await admin
      .from("social_accounts")
      .select("id, slot_index")
      .eq("organization_id", context.session.organizationId)
      .eq("provider", provider)
      .eq("external_id", externalId)
      .maybeSingle();

    const { data: account, error } = await admin
      .from("social_accounts")
      .upsert(
        {
          organization_id: context.session.organizationId,
          provider,
          external_id: externalId,
          name,
          username,
          status: "connected",
          connected_by: context.session.userId,
          token_expires_at: payload.userTokenExpiresAt,
          slot_index: existingRow?.slot_index ?? nextFreeSlot(),
        },
        { onConflict: "organization_id,provider,external_id" },
      )
      .select("id")
      .single();
    if (error || !account) return { error: error?.message ?? "The account could not be saved." };
    const { error: secretError } = await admin.from("social_account_secrets").upsert({
      social_account_id: account.id,
      access_token_ciphertext: encryptSecret(page.accessToken),
      updated_at: new Date().toISOString(),
    });
    if (secretError) return { error: secretError.message };
  }

  await admin.from("meta_user_tokens").upsert(
    {
      organization_id: context.session.organizationId,
      connected_by: context.session.userId,
      access_token_ciphertext: encryptSecret(payload.userToken),
      expires_at: payload.userTokenExpiresAt,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "organization_id" },
  );
  await context.supabase.from("oauth_handoffs").delete().eq("id", handoff.id);
  await context.supabase.from("activity_events").insert({
    organization_id: context.session.organizationId,
    actor_id: context.session.userId,
    action: "accounts_connected",
    entity_type: "social_account",
  });
  revalidatePath("/[locale]/accounts", "page");
  return { notice: "Selected accounts were connected. Tokens stay on the server." };
}

export async function updateAccountSlot(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canManage(context.session.role)) return { error: "Only owners and admins can configure account slots." };

  const slotRaw = formData.get("slotIndex");
  const parsed = z
    .object({
      accountId: z.string().uuid(),
      slotIndex: slotRaw ? z.coerce.number().int().min(1).max(25) : z.null(),
      slotLabel: z.string().trim().max(80).optional(),
      brandNotes: z.string().trim().max(500).optional(),
    })
    .safeParse({
      accountId: formData.get("accountId"),
      slotIndex: slotRaw || null,
      slotLabel: formData.get("slotLabel") || undefined,
      brandNotes: formData.get("brandNotes") || undefined,
    });
  if (!parsed.success) return { error: "Check the slot details." };

  const { error } = await context.supabase
    .from("social_accounts")
    .update({
      slot_index: parsed.data.slotIndex,
      slot_label: parsed.data.slotLabel ?? null,
      brand_notes: parsed.data.brandNotes ?? null,
    })
    .eq("id", parsed.data.accountId)
    .eq("organization_id", context.session.organizationId);

  if (error) return { error: error.message };
  revalidatePath("/[locale]/accounts", "page");
  return { notice: "Account slot saved." };
}

export async function disconnectAccount(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canManage(context.session.role)) return { error: "Only owners and admins can disconnect accounts." };
  const accountId = z.string().uuid().safeParse(formData.get("accountId"));
  if (!accountId.success) return { error: "The account is invalid." };
  const { data: account } = await context.supabase
    .from("social_accounts")
    .select("id")
    .eq("id", accountId.data)
    .eq("organization_id", context.session.organizationId)
    .maybeSingle();
  if (!account) return { error: "That account is not in this workspace." };
  const admin = createAdminClient();
  if (!admin) return { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." };
  await admin.from("social_account_secrets").delete().eq("social_account_id", account.id);
  const { error } = await admin.from("social_accounts").update({ status: "disconnected" }).eq("id", account.id);
  if (error) return { error: error.message };
  await context.supabase.from("activity_events").insert({
    organization_id: context.session.organizationId,
    actor_id: context.session.userId,
    action: "account_disconnected",
    entity_type: "social_account",
    entity_id: account.id,
  });
  revalidatePath("/[locale]/accounts", "page");
  return { notice: "The account was disconnected and its token was deleted." };
}
