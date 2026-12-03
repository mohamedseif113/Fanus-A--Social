"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/forms/state";
import { canManage, workspaceContext } from "@/lib/workspace/access";
import type { BrandProfile } from "@/types/database";

function validTimeZone(tz: string) {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export async function updateWorkspaceSettings(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canManage(context.session.role)) return { error: "Only owners and admins can change workspace settings." };

  const parsed = z
    .object({
      timezone: z.string().trim().min(2).max(60),
      maxSocialAccounts: z.coerce.number().int().min(1).max(25),
      requireApproval: z.boolean(),
      autoPublishApproved: z.boolean(),
      weeklyStrategyEnabled: z.boolean(),
      weeklyStrategyDay: z.coerce.number().int().min(1).max(7),
      weeklyReportEnabled: z.boolean(),
      companyName: z.string().trim().max(120).optional(),
      sector: z.string().trim().max(120).optional(),
      description: z.string().trim().max(1000).optional(),
      brandVoice: z.string().trim().max(400).optional(),
      targetAudience: z.string().trim().max(400).optional(),
      productsServices: z.string().trim().max(600).optional(),
      defaultHashtags: z.string().trim().max(400).optional(),
      visualStyle: z.string().trim().max(400).optional(),
    })
    .safeParse({
      timezone: formData.get("timezone"),
      maxSocialAccounts: formData.get("maxSocialAccounts"),
      requireApproval: formData.get("requireApproval") === "on",
      autoPublishApproved: formData.get("autoPublishApproved") === "on",
      weeklyStrategyEnabled: formData.get("weeklyStrategyEnabled") === "on",
      weeklyStrategyDay: formData.get("weeklyStrategyDay") || 1,
      weeklyReportEnabled: formData.get("weeklyReportEnabled") === "on",
      companyName: formData.get("companyName") || undefined,
      sector: formData.get("sector") || undefined,
      description: formData.get("description") || undefined,
      brandVoice: formData.get("brandVoice") || undefined,
      targetAudience: formData.get("targetAudience") || undefined,
      productsServices: formData.get("productsServices") || undefined,
      defaultHashtags: formData.get("defaultHashtags") || undefined,
      visualStyle: formData.get("visualStyle") || undefined,
    });

  if (!parsed.success || !validTimeZone(parsed.data.timezone)) {
    return { error: "Check the timezone and settings fields." };
  }

  const brandProfile: BrandProfile = {
    companyName: parsed.data.companyName,
    sector: parsed.data.sector,
    description: parsed.data.description,
    brandVoice: parsed.data.brandVoice,
    targetAudience: parsed.data.targetAudience,
    productsServices: parsed.data.productsServices,
    defaultHashtags: parsed.data.defaultHashtags
      ? parsed.data.defaultHashtags
          .split(",")
          .map((tag) => tag.trim().replace(/^#/, ""))
          .filter(Boolean)
      : [],
    visualStyle: parsed.data.visualStyle,
  };

  const { error } = await context.supabase
    .from("organizations")
    .update({
      timezone: parsed.data.timezone,
      max_social_accounts: parsed.data.maxSocialAccounts,
      require_approval: parsed.data.requireApproval,
      auto_publish_approved: parsed.data.autoPublishApproved,
      weekly_strategy_enabled: parsed.data.weeklyStrategyEnabled,
      weekly_strategy_day: parsed.data.weeklyStrategyDay,
      weekly_report_enabled: parsed.data.weeklyReportEnabled,
      brand_profile: brandProfile,
    })
    .eq("id", context.session.organizationId);

  if (error) return { error: error.message };
  revalidatePath("/[locale]/settings", "page");
  revalidatePath("/[locale]/accounts", "page");
  return { notice: "Workspace brand identity and automation settings were saved." };
}
