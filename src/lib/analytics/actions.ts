"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/forms/state";
import { createAdminClient } from "@/lib/supabase/admin";
import { canEdit, workspaceContext } from "@/lib/workspace/access";
import { collectInsightsForOrg } from "./insights";
import { generatePerformanceReport } from "./reports";

export async function collectInsightsAction(_: FormState, _formData?: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot collect insights." };
  const admin = createAdminClient();
  if (!admin) return { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." };

  const result = await collectInsightsForOrg(admin, context.session.organizationId);
  revalidatePath("/[locale]/analytics", "page");
  revalidatePath("/[locale]", "page");
  if (result.accountSnapshotsStored === 0 && result.postSnapshotsStored === 0 && result.errors.length > 0) {
    return { error: result.errors[0] };
  }
  return {
    notice: `Collected ${result.accountSnapshotsStored} account snapshot(s) and ${result.postSnapshotsStored} post snapshot(s).${result.errors.length ? ` Warnings: ${result.errors[0]}` : ""}`,
  };
}

export async function generateReportAction(_: FormState, formData: FormData): Promise<FormState> {
  const context = await workspaceContext();
  if (!context.ok) return { error: "The workspace is not available." };
  if (!canEdit(context.session.role)) return { error: "This role cannot generate reports." };

  const periodKind = z.enum(["weekly", "monthly"]).safeParse(formData.get("periodKind"));
  if (!periodKind.success) return { error: "Invalid report period." };

  const result = await generatePerformanceReport({
    client: context.supabase,
    organizationId: context.session.organizationId,
    periodKind: periodKind.data,
    userId: context.session.userId,
  });

  revalidatePath("/[locale]/analytics", "page");
  return result.ok ? { notice: "Report generated from stored snapshots." } : { error: result.error };
}
