import Link from "next/link";

import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/logout-button";
import { CampaignList } from "@/components/campaign-list";
import { CreateCampaignModal } from "@/components/create-campaign-modal";
import { LanguageList } from "@/components/language-list";
import { AddLanguageDialog } from "@/components/add-language-dialog";
import { NameplateList } from "@/components/nameplate-list";
import { AddNameplateDialog } from "@/components/add-nameplate-dialog";
import type {
  Campaign,
  Language,
  Nameplate,
  Profile,
} from "@/types/database";

/**
 * Home page (Part 4).
 *
 * Authenticated landing view: user info, Campaigns, and the global libraries
 * (Languages, Nameplates). All data is fetched server-side. Libraries only
 * show active rows (soft delete = active false). Tracker UI and drag-and-drop
 * are added in later phases.
 */
export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The protected layout guarantees an authenticated user with a profile.
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user!.id)
    .single<Profile>();

  // All queries run in parallel.
  const [
    { data: campaigns },
    { data: allStructureRows },
    { data: languages },
    { data: nameplates },
  ] = await Promise.all([
    supabase
      .from("campaigns")
      .select("*")
      .order("created_at", { ascending: false })
      .returns<Campaign[]>(),
    supabase
      .from("campaign_structures")
      .select("campaign_id")
      .returns<{ campaign_id: string }[]>(),
    supabase
      .from("languages")
      .select("*")
      .eq("active", true)
      .order("code", { ascending: true })
      .returns<Language[]>(),
    supabase
      .from("nameplates")
      .select("*")
      .eq("active", true)
      .order("name", { ascending: true })
      .returns<Nameplate[]>(),
  ]);

  const structureCounts: Record<string, number> = {};
  for (const row of allStructureRows ?? []) {
    structureCounts[row.campaign_id] =
      (structureCounts[row.campaign_id] ?? 0) + 1;
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-8 p-8">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Campaign Operations Tracker</h1>
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Dashboard
          </Link>
          <LogoutButton />
        </div>
      </header>

      <section className="flex flex-col gap-1 text-sm">
        <p>
          <span className="text-muted-foreground">Name: </span>
          {profile?.full_name ?? "—"}
        </p>
        <p>
          <span className="text-muted-foreground">Role: </span>
          {profile?.role ?? "—"}
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Campaigns</h2>
          {profile?.role === "admin" && (
            <CreateCampaignModal campaigns={campaigns ?? []} />
          )}
        </div>
        <CampaignList campaigns={campaigns ?? []} structureCounts={structureCounts} />
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Languages</h2>
          {profile?.role === "admin" && <AddLanguageDialog />}
        </div>
        <LanguageList languages={languages ?? []} />
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Nameplates</h2>
          {profile?.role === "admin" && <AddNameplateDialog />}
        </div>
        <NameplateList nameplates={nameplates ?? []} />
      </section>
    </main>
  );
}
