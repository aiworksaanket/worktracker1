import type { Nameplate } from "@/types/database";

/**
 * Nameplates are a global library — every active nameplate is available in every
 * campaign type and tactic. Only exclude rows already selected for the current node.
 */
export function filterAvailableNameplates(
  allNameplates: Nameplate[],
  selectedIds: Set<string>
): Nameplate[] {
  return allNameplates.filter((n) => n.active && !selectedIds.has(n.id));
}

export function mergeNameplate(
  existing: Nameplate[],
  created: Nameplate
): Nameplate[] {
  if (existing.some((n) => n.id === created.id)) return existing;
  return [...existing, created].sort((a, b) => a.name.localeCompare(b.name));
}
