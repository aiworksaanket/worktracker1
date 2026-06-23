"use client";

import { useState, useEffect } from "react";

import { createClient } from "@/lib/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

/** History row with embedded nameplate, language, and profile data. */
type HistoryRow = {
  id: string;
  old_status: string;
  new_status: string;
  created_at: string;
  nameplates: { name: string } | null;
  languages: { code: string } | null;
  profiles: { full_name: string | null } | null;
};

/**
 * Modal that lazily fetches and displays the status-change history for a
 * campaign. Read-only — no editing, no undo.
 */
export function HistoryModal({
  campaignId,
  open,
  onClose,
}: {
  campaignId: string;
  open: boolean;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    const supabase = createClient();
    supabase
      .from("campaign_tracker_history")
      .select("*, nameplates(name), languages(code), profiles(full_name)")
      .eq("campaign_id", campaignId)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setRows((data ?? []) as HistoryRow[]);
        setLoading(false);
      });
  }, [open, campaignId]);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onClose(); }}>
      <DialogContent className="sm:max-w-2xl" showCloseButton>
        <DialogHeader>
          <DialogTitle>History</DialogTitle>
        </DialogHeader>

        {loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Loading…
          </p>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No history yet.
          </p>
        ) : (
          <div className="max-h-[55vh] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-popover">
                <tr className="border-b">
                  <th className="py-2 pr-4 text-left font-medium text-muted-foreground">
                    Nameplate
                  </th>
                  <th className="py-2 pr-4 text-left font-medium text-muted-foreground">
                    Language
                  </th>
                  <th className="py-2 pr-4 text-left font-medium text-muted-foreground">
                    From
                  </th>
                  <th className="py-2 pr-4 text-left font-medium text-muted-foreground">
                    To
                  </th>
                  <th className="py-2 pr-4 text-left font-medium text-muted-foreground">
                    User
                  </th>
                  <th className="py-2 text-left font-medium text-muted-foreground">
                    Date
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="py-2 pr-4">
                      {row.nameplates?.name ?? "—"}
                    </td>
                    <td className="py-2 pr-4">
                      {row.languages?.code ?? "—"}
                    </td>
                    <td className="py-2 pr-4 capitalize">{row.old_status}</td>
                    <td className="py-2 pr-4 capitalize">{row.new_status}</td>
                    <td className="py-2 pr-4">
                      {row.profiles?.full_name ?? "—"}
                    </td>
                    <td className="py-2 text-muted-foreground">
                      {new Date(row.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}
