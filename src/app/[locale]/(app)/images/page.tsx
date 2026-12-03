import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DeleteImageButton, ImageForms } from "@/components/images/image-forms";
import { PageHeader } from "@/components/layout/page-header";
import { aiPublicStatus } from "@/lib/ai/config";
import { canEdit, canManage, workspaceContext } from "@/lib/workspace/access";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Modules.images" });
  return { title: t("title") };
}

export default async function ImagesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const heading = await getTranslations("Modules.images");
  const t = await getTranslations("Phase2");
  const context = await workspaceContext();
  const ai = aiPublicStatus();
  if (!context.ok) return <PageHeader title={heading("title")} description={heading("description")} />;
  const { data: assets } = await context.supabase
    .from("media_assets")
    .select("id, storage_path, prompt, format, created_at")
    .eq("organization_id", context.session.organizationId)
    .order("created_at", { ascending: false })
    .limit(24);
  const previews = await Promise.all(
    (assets ?? []).map(async (asset) => {
      const signed = await context.supabase.storage.from("media").createSignedUrl(asset.storage_path, 60 * 10);
      return { ...asset, url: signed.data?.signedUrl ?? null };
    }),
  );
  const deletable = canManage(context.session.role);
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={heading("title")} description={heading("description")} />
      {!ai.configured ? <p className="text-sm text-muted-foreground">{t("missing")} {ai.missing.join(", ")}</p> : null}
      {canEdit(context.session.role) ? <ImageForms /> : null}
      {previews.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {previews.map((asset) => (
            <li key={asset.id} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
              {asset.url ? <img src={asset.url} alt={asset.prompt ?? ""} className="aspect-square w-full object-cover" /> : null}
              <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                <p className="text-sm text-muted-foreground">
                  {asset.format ? `[${asset.format}] ` : ""}
                  {asset.prompt || asset.created_at}
                </p>
                {deletable ? <DeleteImageButton assetId={asset.id} /> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground">{t("noImages")}</p>}
    </div>
  );
}
