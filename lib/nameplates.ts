import type { Nameplate } from "@/types/database";

/**
 * Available (not-yet-selected) nameplates for the Builder picker.
 *
 * When `allowedIds` is null, every active nameplate is eligible (campaign type
 * has no nameplate groups configured — legacy fallback). When a Set is passed,
 * only those IDs may be newly selected. Already-selected IDs are excluded here;
 * callers still render them from the full catalog so out-of-group selections
 * remain visible.
 */
export function filterAvailableNameplates(
  allNameplates: Nameplate[],
  selectedIds: Set<string>,
  allowedIds: Set<string> | null = null
): Nameplate[] {
  return allNameplates.filter((n) => {
    if (!n.active || selectedIds.has(n.id)) return false;
    if (allowedIds && !allowedIds.has(n.id)) return false;
    return true;
  });
}

export function mergeNameplate(
  existing: Nameplate[],
  created: Nameplate
): Nameplate[] {
  if (existing.some((n) => n.id === created.id)) return existing;
  return [...existing, created].sort((a, b) => a.name.localeCompare(b.name));
}
