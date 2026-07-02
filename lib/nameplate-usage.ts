import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

export type NameplateUsage = {
  templateAssignments: number;
  structureAssignments: number;
  trackerItems: number;
  campaigns: number;
};

export function isNameplateInUse(usage: NameplateUsage): boolean {
  return (
    usage.templateAssignments > 0 ||
    usage.structureAssignments > 0 ||
    usage.trackerItems > 0
  );
}

export function totalNameplateReferences(usage: NameplateUsage): number {
  return (
    usage.templateAssignments + usage.structureAssignments + usage.trackerItems
  );
}

/** Batch usage counts for nameplate rename/delete warnings. */
export async function fetchNameplateUsageMap(
  supabase: SupabaseClient<Database>,
  nameplateIds: string[]
): Promise<Map<string, NameplateUsage>> {
  const usage = new Map<string, NameplateUsage>();
  if (nameplateIds.length === 0) return usage;

  for (const id of nameplateIds) {
    usage.set(id, {
      templateAssignments: 0,
      structureAssignments: 0,
      trackerItems: 0,
      campaigns: 0,
    });
  }

  const [
    { data: templateRows },
    { data: structureRows },
    { data: trackerRows },
  ] = await Promise.all([
    supabase
      .from("campaign_type_region_tactic_nameplates")
      .select("nameplate_id")
      .in("nameplate_id", nameplateIds),
    supabase
      .from("campaign_structure_nameplates")
      .select("nameplate_id")
      .in("nameplate_id", nameplateIds),
    supabase
      .from("campaign_tracker_items")
      .select("nameplate_id, campaign_id")
      .in("nameplate_id", nameplateIds),
  ]);

  for (const row of templateRows ?? []) {
    const u = usage.get(row.nameplate_id);
    if (u) u.templateAssignments++;
  }

  for (const row of structureRows ?? []) {
    const u = usage.get(row.nameplate_id);
    if (u) u.structureAssignments++;
  }

  const campaignsByNameplate = new Map<string, Set<string>>();
  for (const row of trackerRows ?? []) {
    const u = usage.get(row.nameplate_id);
    if (u) u.trackerItems++;
    if (!campaignsByNameplate.has(row.nameplate_id)) {
      campaignsByNameplate.set(row.nameplate_id, new Set());
    }
    campaignsByNameplate.get(row.nameplate_id)!.add(row.campaign_id);
  }

  for (const [id, set] of campaignsByNameplate) {
    const u = usage.get(id);
    if (u) u.campaigns = set.size;
  }

  return usage;
}

export function formatRenameWarning(
  oldDisplay: string,
  newDisplay: string,
  usage: NameplateUsage
): string {
  const parts: string[] = [];

  if (usage.templateAssignments > 0) {
    parts.push(
      `${usage.templateAssignments} campaign type template assignment${usage.templateAssignments !== 1 ? "s" : ""}`
    );
  }
  if (usage.structureAssignments > 0) {
    parts.push(
      `${usage.structureAssignments} campaign structure${usage.structureAssignments !== 1 ? "s" : ""}`
    );
  }
  if (usage.trackerItems > 0) {
    parts.push(
      `${usage.trackerItems} tracker item${usage.trackerItems !== 1 ? "s" : ""}`
    );
  }

  const detail =
    parts.length > 0
      ? parts.join(", ")
      : "one or more campaign references";

  const campaignNote =
    usage.campaigns > 0
      ? ` across ${usage.campaigns} campaign${usage.campaigns !== 1 ? "s" : ""}`
      : "";

  return `Rename "${oldDisplay}" to "${newDisplay}"? This nameplate is used in ${detail}${campaignNote}. The updated name will appear everywhere it is referenced — in Campaign Builder templates, generated structures, and the Work Tracker.`;
}
