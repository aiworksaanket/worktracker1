"use client";

import { Calendar } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type GoLiveDateEditorPanelProps = {
  draftDate: string;
  selectedCount: number;
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: () => void;
  onDraftChange: (date: string) => void;
};

export function GoLiveDateChangeButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="ml-auto shrink-0"
      onClick={onClick}
    >
      <Calendar className="h-3 w-3" />
      Change Date
    </Button>
  );
}

export function GoLiveDateEditorPanel({
  draftDate,
  selectedCount,
  saving,
  error,
  onCancel,
  onSave,
  onDraftChange,
}: GoLiveDateEditorPanelProps) {
  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
      <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        Go Live Date
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          value={draftDate}
          onChange={(e) => onDraftChange(e.target.value)}
          className="h-8 w-auto min-w-[9.5rem]"
        />
        <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={saving || selectedCount === 0 || !draftDate}
          onClick={onSave}
        >
          Save
        </Button>
      </div>
      {error && <p className="text-[11px] text-destructive">{error}</p>}
      <p className="text-[11px] text-muted-foreground">
        {selectedCount === 0
          ? "Select nameplate cards or individual language chips below."
          : `${selectedCount} item${selectedCount !== 1 ? "s" : ""} selected.`}
      </p>
    </div>
  );
}
