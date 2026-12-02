import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("NotFound");

  return (
    <div className="mx-auto flex min-h-[50vh] w-full max-w-lg flex-col justify-center gap-3 px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-sm leading-6 text-muted-foreground">{t("description")}</p>
      <Link href="/" className="text-sm font-medium text-primary">
        {t("action")}
      </Link>
    </div>
  );
}
