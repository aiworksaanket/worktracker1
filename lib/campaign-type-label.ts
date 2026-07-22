import {
  PACING_VIEW_CAMPAIGN_TYPE,
  PACING_VIEW_LABELS,
} from "@/lib/pacing/constants";

/** Prefer pacing display labels (ITTT July) when the DB type maps to a pacing view. */
export function campaignTypeNavLabel(typeName: string): string {
  const slug = Object.entries(PACING_VIEW_CAMPAIGN_TYPE).find(
    ([, name]) => name === typeName
  )?.[0];
  if (slug && PACING_VIEW_LABELS[slug]) return PACING_VIEW_LABELS[slug];
  return typeName;
}
