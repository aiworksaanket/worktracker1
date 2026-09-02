"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  displayNameplateName,
  nameplatesInGroup,
  partitionNameplatesByGroup,
  type NameplateGroupView,
} from "@/lib/nameplate-groups";
import { cn } from "@/lib/utils";
import type { Nameplate } from "@/types/database";

const ORPHANS_KEY = "__orphans__";
const UNASSIGNED_KEY = "__unassigned__";

/**
 * Campaign Builder nameplate picker.
 * Selection still writes nameplate IDs only — groups are a filter/presentation layer.
 */
export function BuilderNameplatePicker({
  allNameplates,
  selectedIds,
  groups,
  showUnassigned,
  onMove,
  onMoveMany,
}: {
  allNameplates: Nameplate[];
  selectedIds: Set<string>;
  groups: NameplateGroupView[];
  showUnassigned: boolean;
  onMove: (npId: string, to: "selected" | "available") => void;
  onMoveMany: (npIds: string[], to: "selected" | "available") => void;
}) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set([ORPHANS_KEY])
  );
  const [query, setQuery] = useState("");

  const needle = query.trim().toLowerCase();

  const unassigned = useMemo(() => {
    if (!showUnassigned) return [];
    return partitionNameplatesByGroup(allNameplates, groups).unassigned;
  }, [allNameplates, groups, showUnassigned]);

  const firstGroupIdByNameplate = useMemo(() => {
    const first = new Map<string, string>();
    for (const group of groups) {
      for (const id of group.nameplateIds) {
        if (!first.has(id)) first.set(id, group.id);
      }
    }
    return first;
  }, [groups]);

  const otherGroupNamesByNameplate = useMemo(() => {
    const names = new Map<string, string[]>();
    for (const group of groups) {
      for (const id of group.nameplateIds) {
        const list = names.get(id) ?? [];
        list.push(group.name);
        names.set(id, list);
      }
    }
    const others = new Map<string, string[]>();
    for (const [id, groupNames] of names) {
      if (groupNames.length > 1) others.set(id, groupNames);
    }
    return others;
  }, [groups]);

  const visibleIds = useMemo(() => {
    const ids = new Set<string>();
    for (const group of groups) {
      for (const id of group.nameplateIds) ids.add(id);
    }
    for (const np of unassigned) ids.add(np.id);
    return ids;
  }, [groups, unassigned]);

  const orphans = useMemo(
    () =>
      allNameplates.filter(
        (n) => selectedIds.has(n.id) && !visibleIds.has(n.id)
      ),
    [allNameplates, selectedIds, visibleIds]
  );

  const sections = useMemo(
    () =>
      groups.map((group) => {
        const nameplates = nameplatesInGroup(
          allNameplates,
          group,
          selectedIds
        );
        const filtered = needle
          ? nameplates.filter((n) =>
              displayNameplateName(n).toLowerCase().includes(needle)
            )
          : nameplates;
        const selectedCount = nameplates.filter((n) =>
          selectedIds.has(n.id)
        ).length;
        return { group, nameplates, filtered, selectedCount };
      }),
    [allNameplates, groups, needle, selectedIds]
  );

  const visibleSections = needle
    ? sections.filter((s) => s.filtered.length > 0)
    : sections;

  const filteredOrphans = needle
    ? orphans.filter((n) =>
        displayNameplateName(n).toLowerCase().includes(needle)
      )
    : orphans;

  const filteredUnassigned = needle
    ? unassigned.filter((n) =>
        displayNameplateName(n).toLowerCase().includes(needle)
      )
    : unassigned;

  const unassignedSelectedCount = unassigned.filter((n) =>
    selectedIds.has(n.id)
  ).length;

  const hasAnyRows =
    filteredOrphans.length > 0 ||
    visibleSections.length > 0 ||
    filteredUnassigned.length > 0;

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">
        {showUnassigned
          ? "Showing all nameplate groups. Link groups to this campaign type to show only those groups."
          : "Showing nameplates from the groups configured for this campaign type."}
      </p>
      <Input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search nameplates"
        className="h-8 max-w-md"
        aria-label="Search nameplates"
      />

      {filteredOrphans.length > 0 ? (
        <PickerGroup
          title="Currently selected"
          countLabel={`${filteredOrphans.length} Nameplate${filteredOrphans.length === 1 ? "" : "s"}`}
          selectedCount={filteredOrphans.length}
          expanded={expandedIds.has(ORPHANS_KEY) || Boolean(needle)}
          onToggle={() => toggleExpanded(ORPHANS_KEY)}
          description="Already on this campaign, even if no longer in a configured group."
        >
          {filteredOrphans.map((np) => (
            <NameplateCheckRow
              key={np.id}
              htmlId={`np-pick-orphan-${np.id}`}
              np={np}
              checked
              note="Existing selection"
              onCheckedChange={(checked) =>
                onMove(np.id, checked ? "selected" : "available")
              }
            />
          ))}
        </PickerGroup>
      ) : null}

      {!hasAnyRows ? (
        <p className="text-sm text-muted-foreground">
          {needle
            ? "No nameplates match that search."
            : "No nameplates in these groups."}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {visibleSections.map(
            ({ group, nameplates, filtered, selectedCount }) => {
              const expanded = expandedIds.has(group.id) || Boolean(needle);
              return (
                <NameplateGroupChecks
                  key={group.id}
                  groupId={group.id}
                  title={group.name}
                  nameplates={nameplates}
                  filtered={filtered}
                  selectedCount={selectedCount}
                  selectedIds={selectedIds}
                  expanded={expanded}
                  onToggle={() => toggleExpanded(group.id)}
                  firstGroupIdByNameplate={firstGroupIdByNameplate}
                  otherGroupNamesByNameplate={otherGroupNamesByNameplate}
                  onMove={onMove}
                  onMoveMany={onMoveMany}
                />
              );
            }
          )}
          {showUnassigned && (needle ? filteredUnassigned.length > 0 : unassigned.length > 0) ? (
            <NameplateGroupChecks
              groupId={UNASSIGNED_KEY}
              title="Unassigned"
              description="Not in any nameplate group."
              nameplates={unassigned}
              filtered={filteredUnassigned}
              selectedCount={unassignedSelectedCount}
              selectedIds={selectedIds}
              expanded={expandedIds.has(UNASSIGNED_KEY) || Boolean(needle)}
              onToggle={() => toggleExpanded(UNASSIGNED_KEY)}
              firstGroupIdByNameplate={firstGroupIdByNameplate}
              otherGroupNamesByNameplate={otherGroupNamesByNameplate}
              onMove={onMove}
              onMoveMany={onMoveMany}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function NameplateGroupChecks({
  groupId,
  title,
  description,
  nameplates,
  filtered,
  selectedCount,
  selectedIds,
  expanded,
  onToggle,
  firstGroupIdByNameplate,
  otherGroupNamesByNameplate,
  onMove,
  onMoveMany,
}: {
  groupId: string;
  title: string;
  description?: string;
  nameplates: Nameplate[];
  filtered: Nameplate[];
  selectedCount: number;
  selectedIds: Set<string>;
  expanded: boolean;
  onToggle: () => void;
  firstGroupIdByNameplate: Map<string, string>;
  otherGroupNamesByNameplate: Map<string, string[]>;
  onMove: (npId: string, to: "selected" | "available") => void;
  onMoveMany: (npIds: string[], to: "selected" | "available") => void;
}) {
  const unselected = filtered
    .filter((n) => !selectedIds.has(n.id))
    .map((n) => n.id);
  const selectedInView = filtered
    .filter((n) => selectedIds.has(n.id))
    .map((n) => n.id);

  return (
    <PickerGroup
      title={title}
      countLabel={`${nameplates.length} Nameplate${nameplates.length === 1 ? "" : "s"}`}
      selectedCount={selectedCount}
      expanded={expanded}
      onToggle={onToggle}
      description={description}
      actions={
        expanded ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={unselected.length === 0}
              onClick={() => onMoveMany(unselected, "selected")}
            >
              Select all
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedInView.length === 0}
              onClick={() => onMoveMany(selectedInView, "available")}
            >
              Clear
            </Button>
          </>
        ) : null
      }
    >
      {filtered.map((np) => {
        const isDuplicate =
          (otherGroupNamesByNameplate.get(np.id)?.length ?? 0) > 1;
        const isFirstAppearance =
          firstGroupIdByNameplate.get(np.id) === groupId;
        const checked = selectedIds.has(np.id);
        const alsoIn = (otherGroupNamesByNameplate.get(np.id) ?? [])
          .filter((name) => name !== title)
          .join(", ");
        const note = isDuplicate
          ? !isFirstAppearance && checked
            ? "already selected"
            : alsoIn
              ? `also in ${alsoIn}`
              : undefined
          : undefined;
        return (
          <NameplateCheckRow
            key={np.id}
            htmlId={`np-pick-${groupId}-${np.id}`}
            np={np}
            checked={checked}
            note={note}
            onCheckedChange={(nextChecked) =>
              onMove(np.id, nextChecked ? "selected" : "available")
            }
          />
        );
      })}
    </PickerGroup>
  );
}

function PickerGroup({
  title,
  countLabel,
  selectedCount,
  expanded,
  onToggle,
  description,
  actions,
  children,
}: {
  title: string;
  countLabel: string;
  selectedCount: number;
  expanded: boolean;
  onToggle: () => void;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const Chevron = expanded ? ChevronDown : ChevronRight;
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-start justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={onToggle}
          className="min-w-0 flex-1 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-expanded={expanded}
        >
          <h4 className="truncate text-sm font-semibold tracking-tight text-foreground">
            {title}
          </h4>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          ) : null}
          <span className="mt-1 inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Chevron className="size-3.5 shrink-0" aria-hidden="true" />
              {countLabel}
            </span>
            {selectedCount > 0 ? <span>{selectedCount} selected</span> : null}
          </span>
        </button>
        {actions ? (
          <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
            {actions}
          </div>
        ) : null}
      </div>
      {expanded ? <div className="border-t border-border">{children}</div> : null}
    </section>
  );
}

function NameplateCheckRow({
  htmlId,
  np,
  checked,
  note,
  onCheckedChange,
}: {
  htmlId: string;
  np: Nameplate;
  checked: boolean;
  note?: string;
  onCheckedChange: (checked: boolean) => void;
}) {
  const label = displayNameplateName(np);
  return (
    <label
      htmlFor={htmlId}
      className={cn(
        "flex min-w-0 cursor-pointer items-center gap-3 border-b border-border/60 px-4 py-2.5 last:border-b-0",
        checked && "bg-muted/30"
      )}
    >
      <Checkbox
        id={htmlId}
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
      />
      <span className="min-w-0 flex-1 text-sm font-medium leading-snug text-foreground [overflow-wrap:break-word]">
        {label}
        {note ? (
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            {note}
          </span>
        ) : null}
      </span>
    </label>
  );
}
