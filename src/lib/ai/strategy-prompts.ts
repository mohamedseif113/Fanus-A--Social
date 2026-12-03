import { z } from "zod";
import type { BrandProfile, PostFormat } from "@/types/database";

export type StrategyAccountContext = {
  id: string;
  name: string;
  provider: "facebook_page" | "instagram";
  slotLabel?: string | null;
  brandNotes?: string | null;
};

export type PerformanceContext = {
  hasInsightSnapshots: boolean;
  publishedPostCount: number;
  accountSummaries: {
    accountName: string;
    provider: string;
    followers: number | null;
    reach: number | null;
    impressions: number | null;
    engagement: number | null;
  }[];
  topPosts: {
    excerpt: string;
    platform: string;
    reach: number | null;
    engagement: number | null;
    likes: number | null;
    comments: number | null;
  }[];
};

export const strategyItemSchema = z.object({
  dayOfWeek: z.number().int().min(1).max(7),
  localTime: z.string().regex(/^\d{2}:\d{2}$/),
  accountId: z.string().optional(),
  platform: z.enum(["instagram", "facebook_page"]),
  format: z.enum(["feed", "story", "reel", "carousel"]),
  topic: z.string().min(2).max(200),
  caption: z.string().min(5).max(4000),
  hashtags: z.array(z.string()).default([]),
  creativeBrief: z.string().min(3).max(1000),
  imagePrompt: z.string().min(3).max(1500),
});

export const strategyResponseSchema = z.object({
  summary: z.string().min(5).max(2000),
  rationale: z.string().min(5).max(2000),
  items: z.array(strategyItemSchema).min(1).max(10),
});

export type StrategyResponse = z.infer<typeof strategyResponseSchema>;

export function addDaysToIsoDate(isoDate: string, daysToAdd: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + daysToAdd));
  return date.toISOString().slice(0, 10);
}

export function currentMondayIso(reference = new Date()): string {
  const day = reference.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), reference.getUTCDate() + diffToMonday));
  return monday.toISOString().slice(0, 10);
}

export function imageFormatForPostFormat(
  platform: "instagram" | "facebook_page",
  format: PostFormat,
): "square_1_1" | "portrait_4_5" | "story_9_16" | "landscape_1_91_1" {
  if (format === "story" || format === "reel") {
    return "story_9_16";
  }
  if (platform === "instagram") {
    return "portrait_4_5";
  }
  return "landscape_1_91_1";
}

export function buildStrategyPrompt(input: {
  userPrompt: string;
  weekStart: string;
  timezone: string;
  brandProfile: BrandProfile;
  accounts: StrategyAccountContext[];
  performance: PerformanceContext;
}) {
  const brandLines = [
    `Company: ${input.brandProfile.companyName || "Fanus Yazılım"}`,
    `Sector: ${input.brandProfile.sector || "Yazılım ve Dijital Çözümler"}`,
    input.brandProfile.description ? `Description: ${input.brandProfile.description}` : "",
    `Brand Voice: ${input.brandProfile.brandVoice || "Profesyonel, güven veren, sade ve çözüm odaklı Türkçe"}`,
    input.brandProfile.targetAudience ? `Target Audience: ${input.brandProfile.targetAudience}` : "",
    input.brandProfile.productsServices ? `Products/Services: ${input.brandProfile.productsServices}` : "",
    input.brandProfile.visualStyle ? `Visual Style: ${input.brandProfile.visualStyle}` : "",
    input.brandProfile.defaultHashtags?.length
      ? `Brand Hashtags: ${input.brandProfile.defaultHashtags.join(", ")}`
      : "",
  ].filter(Boolean);

  const accountLines = input.accounts.length
    ? input.accounts.map(
        (acc) =>
          `- id="${acc.id}" | provider=${acc.provider} | name="${acc.name}"${acc.slotLabel ? ` | role="${acc.slotLabel}"` : ""}${acc.brandNotes ? ` | notes="${acc.brandNotes}"` : ""}`,
      )
    : ["- No connected social accounts yet; recommend platform='instagram' or 'facebook_page' and leave accountId empty."];

  const perfLines = input.performance.hasInsightSnapshots
    ? [
        `Published posts in workspace: ${input.performance.publishedPostCount}`,
        ...input.performance.accountSummaries.map(
          (a) =>
            `Account ${a.accountName} (${a.provider}): followers=${a.followers ?? "unavailable"}, reach=${a.reach ?? "unavailable"}, impressions=${a.impressions ?? "unavailable"}, engagement=${a.engagement ?? "unavailable"}`,
        ),
        ...input.performance.topPosts.map(
          (p, idx) =>
            `Top post #${idx + 1} (${p.platform}): "${p.excerpt}" | reach=${p.reach ?? "unavailable"}, engagement=${p.engagement ?? "unavailable"}, likes=${p.likes ?? "unavailable"}, comments=${p.comments ?? "unavailable"}`,
        ),
      ]
    : [
        `Published posts in workspace: ${input.performance.publishedPostCount}`,
        "No stored Meta insight snapshots exist yet. Explicitly note in rationale that historical performance metrics are not yet available and do NOT invent any performance numbers.",
      ];

  return [
    "You are the AI Social Media Strategist for Fanus Yazılım.",
    "Write all strategic summaries, rationales, topics, captions, hashtags, and creative briefs in natural, professional Turkish (unless the user explicitly asks for another language).",
    "Do NOT invent metrics, follower counts, or claim any post was published.",
    `Target week starts on Monday ${input.weekStart} (timezone: ${input.timezone}).`,
    "",
    "=== BRAND IDENTITY ===",
    ...brandLines,
    "",
    "=== CONNECTED ACCOUNTS ===",
    ...accountLines,
    "",
    "=== REAL HISTORICAL PERFORMANCE ===",
    ...perfLines,
    "",
    `=== USER REQUEST ===`,
    input.userPrompt,
    "",
    "Return ONLY valid JSON matching this exact shape:",
    JSON.stringify({
      summary: "Haftalık strateji özeti (Türkçe)",
      rationale: "Önceki performans ve marka kimliğine dayalı gerekçe (Türkçe)",
      items: [
        {
          dayOfWeek: 1,
          localTime: "10:30",
          accountId: input.accounts[0]?.id ?? "",
          platform: input.accounts[0]?.provider ?? "instagram",
          format: "feed | story | reel | carousel (use story only for instagram)",
          topic: "Konu başlığı",
          caption: "Doğal ve profesyonel Türkçe gönderi metni",
          hashtags: ["FanusYazilim", "Yazilim"],
          creativeBrief: "Görsel tasarım özeti ve kompozisyon önerisi (Türkçe)",
          imagePrompt: "Detailed clean commercial visual prompt without garbled text for gpt-image-1",
        },
      ],
    }),
    "Include 4 to 7 well-distributed posts across the week (including at least 1 Instagram Story item if an Instagram account is present).",
  ].join("\n");
}
