import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import { Editor } from "@/components/editor/editor";

export default async function SiteEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: site } = await supabase
    .from("sites")
    .select("id, name, slug, status, current_version_id, site_versions!sites_current_version_id_fkey(id, html, css, js)")
    .eq("id", id)
    .maybeSingle();

  if (!site) notFound();

  const version = Array.isArray(site.site_versions) ? site.site_versions[0] : site.site_versions;

  return (
    <Editor
      siteId={site.id}
      siteName={site.name}
      initialHtml={version?.html ?? ""}
      initialCss={version?.css ?? ""}
      initialJs={version?.js ?? ""}
    />
  );
}
