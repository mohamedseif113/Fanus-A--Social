import { getTranslations } from "next-intl/server";
import { PageSkeleton } from "@/components/layout/page-skeleton";

export default async function Loading() {
  const t = await getTranslations("Shell");

  return (
    <>
      <span className="sr-only">{t("loading")}</span>
      <PageSkeleton />
    </>
  );
}
