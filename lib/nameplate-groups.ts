import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  Database,
  Nameplate,
  NameplateGroup,
  NameplateGroupMember,
} from "@/types/database";

/**
 * Nameplate Groups are an organizational/filtering layer for Campaign Builder.
 * They are NOT part of the operational campaign structure (Region → Tactic →
 * Nameplate → Language). Tracker, Campaign Status, Timeline, and Pacing keep
 * using nameplate_id exactly as before.
 */

export type NameplateGroupView = {
  id: string;
  name: string;
  sortOrder: number;
  nameplateIds: string[];
};

export type NameplateGroupSection = {
  group: NameplateGroupView;
  nameplates: Nameplate[];
};

export type PartitionedNameplates = {
  grouped: NameplateGroupSection[];
  unassigned: Nameplate[];
};

export function displayNameplateName(np: Nameplate): string {
  return np.audience ? `${np.name} [${np.audience}]` : np.name;
}

export function buildGroupViews(
  groups: Pick<NameplateGroup, "id" | "name" | "sort_order">[],
  members: Pick<NameplateGroupMember, "group_id" | "nameplate_id">[]
): NameplateGroupView[] {
  const idsByGroup = new Map<string, string[]>();
  for (const m of members) {
    const list = idsByGroup.get(m.group_id) ?? [];
    list.push(m.nameplate_id);
    idsByGroup.set(m.group_id, list);
  }

  return [...groups]
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
    .map((g) => ({
      id: g.id,
      name: g.name,
      sortOrder: g.sort_order,
      nameplateIds: idsByGroup.get(g.id) ?? [],
    }));
}

/** Unassigned = active nameplates with zero group memberships. */
export function partitionNameplatesByGroup(
  nameplates: Nameplate[],
  groups: NameplateGroupView[]
): PartitionedNameplates {
  const assigned = new Set<string>();
  for (const g of groups) {
    for (const id of g.nameplateIds) assigned.add(id);
  }

  const byId = new Map(nameplates.map((n) => [n.id, n]));

  const grouped: NameplateGroupSection[] = groups.map((group) => ({
    group,
    nameplates: group.nameplateIds
      .map((id) => byId.get(id))
      .filter((n): n is Nameplate => Boolean(n && n.active)),
  }));

  const unassigned = nameplates.filter((n) => n.active && !assigned.has(n.id));

  return { grouped, unassigned };
}

/**
 * Nameplates the Builder may offer as *new* selections for a campaign type.
 * `null` means no groups are linked → keep the legacy flat catalog.
 */
export function allowedNameplateIdsForType(
  groups: NameplateGroupView[]
): Set<string> | null {
  if (groups.length === 0) return null;
  const ids = new Set<string>();
  for (const g of groups) {
    for (const id of g.nameplateIds) ids.add(id);
  }
  return ids;
}

/**
 * Groups the Builder should render.
 *
 * Type links still win (filter). If the type has no links yet, use the
 * library groups so Builder shows collapsible lists instead of one flat dump.
 * Dual-list fallback is only when the library has no groups at all.
 */
export function resolveBuilderNameplateCatalog(
  typeGroups: NameplateGroupView[],
  allGroups: NameplateGroupView[]
): { groups: NameplateGroupView[]; restrictToTypeGroups: boolean } {
  if (typeGroups.length > 0) {
    return { groups: typeGroups, restrictToTypeGroups: true };
  }
  return { groups: allGroups, restrictToTypeGroups: false };
}

/**
 * Selected nameplates that are no longer in any group linked to this type.
 * They stay visible so editing an existing campaign cannot silently drop them.
 */
export function orphanedSelectedNameplates(
  allNameplates: Nameplate[],
  selectedIds: Set<string>,
  groups: NameplateGroupView[]
): Nameplate[] {
  const allowed = allowedNameplateIdsForType(groups);
  if (!allowed) return [];
  return allNameplates.filter(
    (n) => selectedIds.has(n.id) && !allowed.has(n.id)
  );
}

/**
 * Nameplates belonging to a group, resolved from the catalog.
 * Active members are always included. Inactive members are included only when
 * they are already selected (so editing cannot hide an existing campaign row).
 */
export function nameplatesInGroup(
  allNameplates: Nameplate[],
  group: NameplateGroupView,
  selectedIds: Set<string> = new Set()
): Nameplate[] {
  const byId = new Map(allNameplates.map((n) => [n.id, n]));
  return group.nameplateIds
    .map((id) => byId.get(id))
    .filter((n): n is Nameplate =>
      Boolean(n && (n.active || selectedIds.has(n.id)))
    );
}

export async function fetchAllNameplateGroupViews(
  supabase: SupabaseClient<Database>
): Promise<NameplateGroupView[]> {
  const [{ data: groups }, { data: members }] = await Promise.all([
    supabase
      .from("nameplate_groups")
      .select("id, name, sort_order")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase.from("nameplate_group_members").select("group_id, nameplate_id"),
  ]);

  return buildGroupViews(groups ?? [], members ?? []);
}

/** Groups linked to a campaign type, in the type's sort order. Empty = fallback. */
export async function fetchNameplateGroupsForCampaignType(
  supabase: SupabaseClient<Database>,
  campaignTypeId: string
): Promise<NameplateGroupView[]> {
  const { data: links } = await supabase
    .from("campaign_type_nameplate_groups")
    .select("group_id, sort_order")
    .eq("campaign_type_id", campaignTypeId)
    .order("sort_order", { ascending: true });

  if (!links || links.length === 0) return [];

  const groupIds = links.map((l) => l.group_id);
  const [{ data: groups }, { data: members }] = await Promise.all([
    supabase
      .from("nameplate_groups")
      .select("id, name, sort_order")
      .in("id", groupIds),
    supabase
      .from("nameplate_group_members")
      .select("group_id, nameplate_id")
      .in("group_id", groupIds),
  ]);

  const views = buildGroupViews(groups ?? [], members ?? []);
  const byId = new Map(views.map((g) => [g.id, g]));
  return links
    .map((l) => {
      const view = byId.get(l.group_id);
      if (!view) return null;
      return { ...view, sortOrder: l.sort_order };
    })
    .filter((g): g is NameplateGroupView => g !== null);
}
