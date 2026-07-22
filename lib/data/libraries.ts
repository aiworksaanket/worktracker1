import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Language, Nameplate, Region, Tactic } from "@/types/database";

export type GlobalLibraries = {
  languages: Language[];
  nameplates: Nameplate[];
  tactics: Tactic[];
  regions: Region[];
};

/**
 * Shared language / nameplate / tactic / region catalogs (request-deduped).
 *
 * What: One parallel fetch of global libraries, memoized per RSC request.
 * Why: Timeline + Builder workspace both need these catalogs.
 * Impact: Medium — removes duplicate Supabase calls within a render tree.
 */
export const getGlobalLibraries = cache(async (): Promise<GlobalLibraries> => {
  const supabase = await createClient();
  const [
    { data: languages },
    { data: nameplates },
    { data: tactics },
    { data: regions },
  ] = await Promise.all([
    supabase
      .from("languages")
      .select("*")
      .eq("active", true)
      .order("code")
      .returns<Language[]>(),
    supabase
      .from("nameplates")
      .select("*")
      .eq("active", true)
      .order("name")
      .returns<Nameplate[]>(),
    supabase
      .from("tactics")
      .select("*")
      .eq("active", true)
      .order("name")
      .returns<Tactic[]>(),
    supabase.from("regions").select("*").order("name").returns<Region[]>(),
  ]);

  return {
    languages: languages ?? [],
    nameplates: nameplates ?? [],
    tactics: tactics ?? [],
    regions: regions ?? [],
  };
});
