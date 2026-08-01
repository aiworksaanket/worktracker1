/**
 * In-memory pending Tracker status overrides, keyed by campaign id.
 *
 * Survives region/tactic switches (same page) and campaign switches within
 * Tracker (component remount). Cleared on successful save or when the user
 * leaves Tracker without saving.
 */

export type TrackerPendingStatus = "pending" | "approval_pending" | "live";

type StatusMap = Map<string, TrackerPendingStatus>;

const pendingByCampaign = new Map<string, StatusMap>();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeTrackerPending(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTrackerPendingStatuses(
  campaignId: string
): Map<string, TrackerPendingStatus> {
  const existing = pendingByCampaign.get(campaignId);
  return existing ? new Map(existing) : new Map();
}

export function setTrackerPendingStatuses(
  campaignId: string,
  next: Map<string, TrackerPendingStatus>
): void {
  if (next.size === 0) {
    if (pendingByCampaign.has(campaignId)) {
      pendingByCampaign.delete(campaignId);
      emit();
    }
    return;
  }
  pendingByCampaign.set(campaignId, new Map(next));
  emit();
}

export function clearTrackerPendingStatuses(campaignId: string): void {
  if (!pendingByCampaign.has(campaignId)) return;
  pendingByCampaign.delete(campaignId);
  emit();
}

export function clearAllTrackerPendingStatuses(): void {
  if (pendingByCampaign.size === 0) return;
  pendingByCampaign.clear();
  emit();
}

export function hasAnyTrackerPendingStatuses(): boolean {
  for (const map of pendingByCampaign.values()) {
    if (map.size > 0) return true;
  }
  return false;
}

/** True when href stays inside the Tracker module (campaign switch OK). */
export function isTrackerInternalHref(href: string): boolean {
  const path = href.split("?")[0] ?? href;
  if (path === "/tracker") return true;
  // Tracker campaign pages only — not /builder, /structure, etc.
  return /^\/campaigns\/[^/]+(?:\/tracker)?$/.test(path);
}
