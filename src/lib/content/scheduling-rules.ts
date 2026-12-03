import type { PostFormat } from "@/types/database";

export function validateScheduleTarget(input: {
  provider: "facebook_page" | "instagram";
  postFormat: PostFormat;
  hasMedia: boolean;
}): { ok: true } | { ok: false; error: string } {
  if (input.provider === "instagram" && !input.hasMedia) {
    return { ok: false, error: "Instagram posts and Stories require an attached image from Media Library." };
  }
  if (input.provider === "facebook_page" && input.postFormat === "story") {
    return { ok: false, error: "Story format is supported for Instagram. Choose Feed for Facebook Pages." };
  }
  return { ok: true };
}

export function resolveScheduleStatus(input: {
  requestedApproval: "schedule" | "request";
  requireApproval: boolean;
  canApproveRole: boolean;
}): "pending_approval" | "scheduled" {
  if (input.requestedApproval === "request") {
    return "pending_approval";
  }
  if (input.requireApproval && !input.canApproveRole) {
    return "pending_approval";
  }
  return "scheduled";
}
