"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth";
import {
  actionOk,
  failFromDb,
  toCaughtActionFailure,
  type ActionResult,
} from "@/lib/errors/action-result";
import { createClient } from "@/lib/supabase/server";
import { requireEntityName } from "@/lib/validation/domain";
import { requireUuid, requireUuidList } from "@/lib/validation/primitives";

function revalidateGroupPaths() {
  revalidatePath("/");
  revalidatePath("/campaign-builder", "layout");
  revalidatePath("/campaign-types", "layout");
}

export async function createNameplateGroup(name: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    const clean = requireEntityName(name, "Group name");
    if (!clean.ok) return { ok: false, error: clean.error };

    const supabase = await createClient();
    const { data: last } = await supabase
      .from("nameplate_groups")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data, error } = await supabase
      .from("nameplate_groups")
      .insert({
        name: clean.value,
        sort_order: (last?.sort_order ?? -1) + 1,
      })
      .select("id")
      .single();

    if (error) {
      return failFromDb(
        error,
        { action: "createNameplateGroup" },
        error.code === "23505"
          ? "A nameplate group with this name already exists."
          : "Failed to create the group."
      );
    }

    revalidateGroupPaths();
    return actionOk(data.id);
  } catch (error) {
    return toCaughtActionFailure(error, { action: "createNameplateGroup" });
  }
}

export async function renameNameplateGroup(
  groupId: string,
  name: string
): Promise<ActionResult> {
  try {
    await requireAdmin();
    const id = requireUuid(groupId, "group");
    if (!id.ok) return { ok: false, error: id.error };
    const clean = requireEntityName(name, "Group name");
    if (!clean.ok) return { ok: false, error: clean.error };

    const supabase = await createClient();
    const { data: existing, error: fetchError } = await supabase
      .from("nameplate_groups")
      .select("id, name")
      .eq("id", id.value)
      .maybeSingle();

    if (fetchError || !existing) {
      return { ok: false, error: "Nameplate group not found." };
    }
    if (existing.name === clean.value) return { ok: true };

    const { error } = await supabase
      .from("nameplate_groups")
      .update({ name: clean.value })
      .eq("id", id.value);

    if (error) {
      return failFromDb(
        error,
        { action: "renameNameplateGroup", meta: { groupId: id.value } },
        error.code === "23505"
          ? "A nameplate group with this name already exists."
          : "Failed to rename the group."
      );
    }

    revalidateGroupPaths();
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "renameNameplateGroup" });
  }
}

export async function deleteNameplateGroup(
  groupId: string
): Promise<ActionResult> {
  try {
    await requireAdmin();
    const id = requireUuid(groupId, "group");
    if (!id.ok) return { ok: false, error: id.error };

    const supabase = await createClient();
    const { data: existing, error: fetchError } = await supabase
      .from("nameplate_groups")
      .select("id")
      .eq("id", id.value)
      .maybeSingle();

    if (fetchError || !existing) {
      return { ok: false, error: "Nameplate group not found." };
    }

    const { error } = await supabase
      .from("nameplate_groups")
      .delete()
      .eq("id", id.value);

    if (error) {
      return failFromDb(
        error,
        { action: "deleteNameplateGroup", meta: { groupId: id.value } },
        "Failed to delete the group."
      );
    }

    revalidateGroupPaths();
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "deleteNameplateGroup" });
  }
}

export async function addNameplatesToGroup(
  groupId: string,
  nameplateIds: string[]
): Promise<ActionResult> {
  try {
    await requireAdmin();
    const gid = requireUuid(groupId, "group");
    if (!gid.ok) return { ok: false, error: gid.error };
    const ids = requireUuidList(nameplateIds, "nameplate");
    if (!ids.ok) return { ok: false, error: ids.error };
    if (ids.value.length === 0) return { ok: true };

    const supabase = await createClient();
    const { error } = await supabase.from("nameplate_group_members").upsert(
      ids.value.map((nameplate_id) => ({
        group_id: gid.value,
        nameplate_id,
      })),
      { onConflict: "group_id,nameplate_id", ignoreDuplicates: true }
    );

    if (error) {
      return failFromDb(
        error,
        { action: "addNameplatesToGroup", meta: { groupId: gid.value } },
        "Failed to add nameplates to the group."
      );
    }

    revalidateGroupPaths();
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "addNameplatesToGroup" });
  }
}

export async function removeNameplateFromGroup(
  groupId: string,
  nameplateId: string
): Promise<ActionResult> {
  try {
    await requireAdmin();
    const gid = requireUuid(groupId, "group");
    if (!gid.ok) return { ok: false, error: gid.error };
    const nid = requireUuid(nameplateId, "nameplate");
    if (!nid.ok) return { ok: false, error: nid.error };

    const supabase = await createClient();
    const { error } = await supabase
      .from("nameplate_group_members")
      .delete()
      .eq("group_id", gid.value)
      .eq("nameplate_id", nid.value);

    if (error) {
      return failFromDb(
        error,
        { action: "removeNameplateFromGroup" },
        "Failed to remove the nameplate from the group."
      );
    }

    revalidateGroupPaths();
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "removeNameplateFromGroup" });
  }
}

/** Replace a nameplate's group memberships (empty list → Unassigned). */
export async function setNameplateGroupMemberships(
  nameplateId: string,
  groupIds: string[]
): Promise<ActionResult> {
  try {
    await requireAdmin();
    const nid = requireUuid(nameplateId, "nameplate");
    if (!nid.ok) return { ok: false, error: nid.error };
    const gids = requireUuidList(groupIds, "group");
    if (!gids.ok) return { ok: false, error: gids.error };

    const supabase = await createClient();
    const unique = [...new Set(gids.value)];

    const { error: delError } = await supabase
      .from("nameplate_group_members")
      .delete()
      .eq("nameplate_id", nid.value);

    if (delError) {
      return failFromDb(
        delError,
        { action: "setNameplateGroupMemberships", meta: { nameplateId: nid.value } },
        "Failed to update group membership."
      );
    }

    if (unique.length > 0) {
      const { error: insError } = await supabase
        .from("nameplate_group_members")
        .insert(
          unique.map((group_id) => ({
            group_id,
            nameplate_id: nid.value,
          }))
        );
      if (insError) {
        return failFromDb(
          insError,
          { action: "setNameplateGroupMemberships", meta: { nameplateId: nid.value } },
          insError.code === "23505"
            ? "That nameplate is already in one of the selected groups."
            : "Failed to update group membership."
        );
      }
    }

    revalidateGroupPaths();
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "setNameplateGroupMemberships" });
  }
}
