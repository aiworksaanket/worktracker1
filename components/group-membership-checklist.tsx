"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { NameplateGroupView } from "@/lib/nameplate-groups";

export function GroupMembershipChecklist({
  groups,
  selectedIds,
  onToggle,
  disabled,
}: {
  groups: NameplateGroupView[];
  selectedIds: Set<string>;
  onToggle: (groupId: string, checked: boolean) => void;
  disabled?: boolean;
}) {
  if (groups.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No groups yet. Create a group first, or leave this unassigned.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {groups.map((g) => {
        const checked = selectedIds.has(g.id);
        const inputId = `group-${g.id}`;
        return (
          <Label
            key={g.id}
            htmlFor={inputId}
            className="flex cursor-pointer items-center gap-2 font-normal"
          >
            <Checkbox
              id={inputId}
              checked={checked}
              disabled={disabled}
              onCheckedChange={(value) => onToggle(g.id, value === true)}
            />
            <span className="text-sm">{g.name}</span>
          </Label>
        );
      })}
    </div>
  );
}
