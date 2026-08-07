import type { PacingView } from "@/types/database";

/** Client-safe pacing view row used by Settings UI. */
export type PacingViewVisibilityRow = Pick<
  PacingView,
  "id" | "slug" | "label" | "campaign_type" | "active" | "show_pacing" | "created_at"
>;
