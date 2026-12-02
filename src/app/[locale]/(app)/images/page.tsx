import { moduleMetadata, ModulePage } from "@/components/layout/module-page";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  return moduleMetadata(locale, "images");
}

export default async function ImagesPage({ params }: Props) {
  const { locale } = await params;
  return <ModulePage locale={locale} moduleKey="images" />;
}
