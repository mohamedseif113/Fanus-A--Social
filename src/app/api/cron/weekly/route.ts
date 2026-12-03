import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateWeeklyStrategyForOrg } from "@/lib/ai/assistant";
import { currentMondayIso } from "@/lib/ai/strategy-prompts";
import { generatePerformanceReport } from "@/lib/analytics/reports";

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}

function isoWeekday(date = new Date()) {
  const day = date.getUTCDay();
  return day === 0 ? 7 : day;
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not configured." }, { status: 500 });

  const { data: orgs } = await admin
    .from("organizations")
    .select("id, weekly_strategy_enabled, weekly_strategy_day, weekly_report_enabled")
    .or("weekly_strategy_enabled.eq.true,weekly_report_enabled.eq.true");

  const todayWeekday = isoWeekday();
  const weekStart = currentMondayIso();
  let strategiesGenerated = 0;
  let reportsGenerated = 0;

  for (const org of orgs ?? []) {
    if (org.weekly_strategy_enabled && org.weekly_strategy_day === todayWeekday) {
      const { count } = await admin
        .from("marketing_strategies")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org.id)
        .eq("week_start", weekStart);
      if ((count ?? 0) === 0) {
        const res = await generateWeeklyStrategyForOrg({
          client: admin,
          organizationId: org.id,
          userId: null,
          prompt: "Bu hafta ne paylaşalım? Marka kimliğimize ve son performans verilerine uygun haftalık plan öner.",
          weekStart,
        });
        if (res.ok) {
          strategiesGenerated += 1;
          await admin.from("workspace_notifications").insert({
            organization_id: org.id,
            kind: "strategy_ready",
            title: "Haftalık AI stratejisi hazır",
            body: `${weekStart} haftası için taslak içerik planı oluşturuldu. Onayınız bekleniyor.`,
            entity_type: "marketing_strategy",
            entity_id: res.strategyId,
          });
        }
      }
    }

    if (org.weekly_report_enabled && todayWeekday === 1) {
      const sixDaysAgo = new Date(Date.now() - 6 * 86_400_000).toISOString();
      const { count } = await admin
        .from("performance_reports")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org.id)
        .eq("period_kind", "weekly")
        .gte("created_at", sixDaysAgo);
      if ((count ?? 0) === 0) {
        const rep = await generatePerformanceReport({
          client: admin,
          organizationId: org.id,
          periodKind: "weekly",
          userId: null,
        });
        if (rep.ok) {
          reportsGenerated += 1;
          await admin.from("workspace_notifications").insert({
            organization_id: org.id,
            kind: "report_ready",
            title: "Haftalık performans raporu oluşturuldu",
            body: "Son 7 günün gerçek Meta içgörü kayıtlarıyla haftalık rapor hazırlandı.",
            entity_type: "performance_report",
            entity_id: rep.reportId,
          });
        }
      }
    }
  }

  return NextResponse.json({ strategiesGenerated, reportsGenerated });
}

export async function POST(request: Request) {
  return GET(request);
}
