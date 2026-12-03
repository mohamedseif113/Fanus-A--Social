"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { collectInsightsAction, generateReportAction } from "@/lib/analytics/actions";
import { Button } from "@/components/ui/button";

export function AnalyticsToolbar() {
  const t3 = useTranslations("Phase3.analytics");
  const [insightsState, collect, collecting] = useActionState(collectInsightsAction, {});
  const [reportState, generateReport, generating] = useActionState(generateReportAction, {});

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <form action={collect}>
          <Button type="submit" size="sm" variant="outline" disabled={collecting}>
            {t3("collectNow")}
          </Button>
        </form>
        <form action={generateReport}>
          <input type="hidden" name="periodKind" value="weekly" />
          <Button type="submit" size="sm" disabled={generating}>
            {t3("generateWeekly")}
          </Button>
        </form>
        <form action={generateReport}>
          <input type="hidden" name="periodKind" value="monthly" />
          <Button type="submit" size="sm" variant="secondary" disabled={generating}>
            {t3("generateMonthly")}
          </Button>
        </form>
      </div>
      {insightsState.error ? <p className="text-xs text-destructive">{insightsState.error}</p> : null}
      {insightsState.notice ? <p className="text-xs text-muted-foreground">{insightsState.notice}</p> : null}
      {reportState.error ? <p className="text-xs text-destructive">{reportState.error}</p> : null}
      {reportState.notice ? <p className="text-xs text-muted-foreground">{reportState.notice}</p> : null}
    </div>
  );
}
