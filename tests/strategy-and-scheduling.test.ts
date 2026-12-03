import assert from "node:assert/strict";
import test from "node:test";
import {
  addDaysToIsoDate,
  buildStrategyPrompt,
  imageFormatForPostFormat,
  strategyResponseSchema,
} from "../src/lib/ai/strategy-prompts.ts";
import { resolveScheduleStatus, validateScheduleTarget } from "../src/lib/content/scheduling-rules.ts";

test("strategy prompt preserves brand identity, Turkish request, and honest missing-metrics rule", () => {
  const prompt = buildStrategyPrompt({
    userPrompt: "Bu hafta ne paylaşalım?",
    weekStart: "2026-12-07",
    timezone: "Europe/Istanbul",
    brandProfile: {
      companyName: "Fanus Yazılım",
      sector: "Yazılım",
      brandVoice: "Profesyonel ve çözüm odaklı",
    },
    accounts: [
      { id: "acc-1", name: "Fanus IG", provider: "instagram", slotLabel: "Ana Hesap" },
      { id: "acc-2", name: "Fanus FB", provider: "facebook_page" },
    ],
    performance: {
      hasInsightSnapshots: false,
      publishedPostCount: 0,
      accountSummaries: [],
      topPosts: [],
    },
  });

  assert.match(prompt, /Fanus Yazılım/);
  assert.match(prompt, /Bu hafta ne paylaşalım\?/);
  assert.match(prompt, /No stored Meta insight snapshots exist yet/);
  assert.equal(addDaysToIsoDate("2026-12-07", 2), "2026-12-09");
  assert.equal(imageFormatForPostFormat("instagram", "story"), "story_9_16");
  assert.equal(imageFormatForPostFormat("instagram", "feed"), "portrait_4_5");
  assert.equal(imageFormatForPostFormat("facebook_page", "feed"), "landscape_1_91_1");
});

test("strategy response schema validates structured weekly strategy output", () => {
  const parsed = strategyResponseSchema.safeParse({
    summary: "Fanus Yazılım için haftalık kurumsal görünürlük planı.",
    rationale: "Henüz geçmiş içgörü kaydı olmadığı için dengeli format dağılımı seçildi.",
    items: [
      {
        dayOfWeek: 1,
        localTime: "10:30",
        accountId: "acc-1",
        platform: "instagram",
        format: "story",
        topic: "Haftalık ürün güncellemesi",
        caption: "Yeni sürümümüzle iş akışlarınızı hızlandırın.",
        hashtags: ["FanusYazilim", "Yazilim"],
        creativeBrief: "Dikey 9:16 sade teknoloji görseli",
        imagePrompt: "Minimalist clean workspace dashboard illustration",
      },
    ],
  });
  assert.equal(parsed.success, true);
});

test("scheduling rules enforce media for Instagram, Story platform check, and workspace approval gate", () => {
  assert.equal(validateScheduleTarget({ provider: "instagram", postFormat: "story", hasMedia: false }).ok, false);
  assert.equal(validateScheduleTarget({ provider: "instagram", postFormat: "story", hasMedia: true }).ok, true);
  assert.equal(validateScheduleTarget({ provider: "facebook_page", postFormat: "story", hasMedia: true }).ok, false);
  assert.equal(validateScheduleTarget({ provider: "facebook_page", postFormat: "feed", hasMedia: false }).ok, true);

  assert.equal(
    resolveScheduleStatus({ requestedApproval: "schedule", requireApproval: true, canApproveRole: false }),
    "pending_approval",
  );
  assert.equal(
    resolveScheduleStatus({ requestedApproval: "schedule", requireApproval: true, canApproveRole: true }),
    "scheduled",
  );
  assert.equal(
    resolveScheduleStatus({ requestedApproval: "schedule", requireApproval: false, canApproveRole: false }),
    "scheduled",
  );
});
