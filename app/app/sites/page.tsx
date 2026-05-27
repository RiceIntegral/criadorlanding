import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { NewSiteDialog } from "@/components/app/new-site-dialog";

export default async function SitesPage() {
  const supabase = await createClient();
  const { data: sites } = await supabase
    .from("sites")
    .select("id, name, slug, status, updated_at")
    .order("updated_at", { ascending: false });

  return (
    <main className="flex-1 px-6 py-10 max-w-6xl mx-auto w-full">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Your sites</h1>
        <NewSiteDialog />
      </div>

      {!sites || sites.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No sites yet</CardTitle>
            <CardDescription>Create your first landing page.</CardDescription>
          </CardHeader>
          <CardContent>
            <NewSiteDialog triggerLabel="Create site" />
          </CardContent>
        </Card>
      ) : (
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sites.map((s) => (
            <li key={s.id}>
              <Link href={`/app/sites/${s.id}`}>
                <Card className="hover:bg-accent/30 transition-colors">
                  <CardHeader>
                    <CardTitle className="text-base">{s.name}</CardTitle>
                    <CardDescription>
                      {s.status} · updated {new Date(s.updated_at).toLocaleString()}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
