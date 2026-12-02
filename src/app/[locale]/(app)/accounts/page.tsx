import { moduleMetadata, ModulePage } from "@/components/layout/module-page";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  return moduleMetadata(locale, "accounts");
}

export default async function AccountsPage({ params }: Props) {
  const { locale } = await params;
  return <ModulePage locale={locale} moduleKey="accounts" />;
}
