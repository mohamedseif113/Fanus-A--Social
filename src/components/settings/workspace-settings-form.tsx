"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { updateWorkspaceSettings } from "@/lib/workspace/settings";
import { Button } from "@/components/ui/button";
import type { BrandProfile } from "@/types/database";

export function WorkspaceSettingsForm({
  timezone,
  maxSocialAccounts,
  requireApproval,
  autoPublishApproved,
  weeklyStrategyEnabled,
  weeklyStrategyDay,
  weeklyReportEnabled,
  brandProfile,
}: {
  timezone: string;
  maxSocialAccounts: number;
  requireApproval: boolean;
  autoPublishApproved: boolean;
  weeklyStrategyEnabled: boolean;
  weeklyStrategyDay: number;
  weeklyReportEnabled: boolean;
  brandProfile: BrandProfile;
}) {
  const t = useTranslations("Phase3.settings");
  const [state, action, pending] = useActionState(updateWorkspaceSettings, {});

  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("companyName")}</span>
        <input
          name="companyName"
          defaultValue={brandProfile.companyName ?? "Fanus Yazılım"}
          className="h-10 rounded-md border border-border bg-background px-3"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("sector")}</span>
        <input
          name="sector"
          defaultValue={brandProfile.sector ?? "Yazılım ve Teknoloji"}
          className="h-10 rounded-md border border-border bg-background px-3"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm md:col-span-2">
        <span className="font-medium">{t("description")}</span>
        <textarea
          name="description"
          defaultValue={brandProfile.description ?? ""}
          placeholder={t("descriptionPlaceholder")}
          className="min-h-20 rounded-md border border-border bg-background p-3"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("brandVoice")}</span>
        <input
          name="brandVoice"
          defaultValue={brandProfile.brandVoice ?? "Profesyonel, güven veren, sade ve çözüm odaklı"}
          className="h-10 rounded-md border border-border bg-background px-3"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("targetAudience")}</span>
        <input
          name="targetAudience"
          defaultValue={brandProfile.targetAudience ?? ""}
          placeholder={t("targetAudiencePlaceholder")}
          className="h-10 rounded-md border border-border bg-background px-3"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("productsServices")}</span>
        <input
          name="productsServices"
          defaultValue={brandProfile.productsServices ?? ""}
          placeholder={t("productsPlaceholder")}
          className="h-10 rounded-md border border-border bg-background px-3"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("defaultHashtags")}</span>
        <input
          name="defaultHashtags"
          defaultValue={(brandProfile.defaultHashtags ?? []).join(", ")}
          placeholder="FanusYazilim, Yazilim, Teknoloji"
          className="h-10 rounded-md border border-border bg-background px-3"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm md:col-span-2">
        <span className="font-medium">{t("visualStyle")}</span>
        <input
          name="visualStyle"
          defaultValue={brandProfile.visualStyle ?? ""}
          placeholder={t("visualStylePlaceholder")}
          className="h-10 rounded-md border border-border bg-background px-3"
        />
      </label>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("timezone")}</span>
        <input
          name="timezone"
          required
          defaultValue={timezone}
          className="h-10 rounded-md border border-border bg-background px-3"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("maxAccounts")}</span>
        <input
          name="maxSocialAccounts"
          type="number"
          min={1}
          max={25}
          defaultValue={maxSocialAccounts}
          className="h-10 rounded-md border border-border bg-background px-3"
        />
      </label>

      <div className="flex flex-col gap-2 text-sm md:col-span-2">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="requireApproval" defaultChecked={requireApproval} />
          {t("requireApproval")}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="autoPublishApproved" defaultChecked={autoPublishApproved} />
          {t("autoPublishApproved")}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="weeklyStrategyEnabled" defaultChecked={weeklyStrategyEnabled} />
          {t("weeklyStrategyEnabled")}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="weeklyReportEnabled" defaultChecked={weeklyReportEnabled} />
          {t("weeklyReportEnabled")}
        </label>
      </div>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("weeklyStrategyDay")}</span>
        <select
          name="weeklyStrategyDay"
          defaultValue={String(weeklyStrategyDay)}
          className="h-10 rounded-md border border-border bg-background px-3"
        >
          <option value="1">{t("days.1")}</option>
          <option value="2">{t("days.2")}</option>
          <option value="3">{t("days.3")}</option>
          <option value="4">{t("days.4")}</option>
          <option value="5">{t("days.5")}</option>
          <option value="6">{t("days.6")}</option>
          <option value="7">{t("days.7")}</option>
        </select>
      </label>

      {state.error ? <p className="text-sm text-destructive md:col-span-2">{state.error}</p> : null}
      {state.notice ? <p className="text-sm text-foreground md:col-span-2">{state.notice}</p> : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>{t("save")}</Button>
      </div>
    </form>
  );
}
