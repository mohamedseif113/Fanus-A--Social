import { moduleMetadata, ModulePage } from "@/components/layout/module-page";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  return moduleMetadata(locale, "calendar");
}

export default async function CalendarPage({ params }: Props) {
  const { locale } = await params;
  return <ModulePage locale={locale} moduleKey="calendar" />;
}
