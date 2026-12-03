"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { retryPublishJob, runDueJobsAction } from "@/lib/publishing/actions";
import { Button } from "@/components/ui/button";

export function RetryButton({ jobId }: { jobId: string }) {
  const t = useTranslations("Phase2");
  const [state, action, pending] = useActionState(retryPublishJob, {});
  return (
    <form action={action}>
      <input type="hidden" name="jobId" value={jobId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>{t("retry")}</Button>
      {state.error ? <p className="mt-2 text-sm text-destructive">{state.error}</p> : null}
      {state.notice ? <p className="mt-2 text-sm">{state.notice}</p> : null}
    </form>
  );
}

export function RunDueJobsButton() {
  const t3 = useTranslations("Phase3.publishing");
  const [state, action, pending] = useActionState(runDueJobsAction, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <Button type="submit" size="sm" variant="outline" className="w-fit" disabled={pending}>
        {t3("runDueNow")}
      </Button>
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      {state.notice ? <p className="text-sm text-muted-foreground">{state.notice}</p> : null}
    </form>
  );
}
