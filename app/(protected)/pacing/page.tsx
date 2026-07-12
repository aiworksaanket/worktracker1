import { redirect } from "next/navigation";

import { ITTT_JULY_VIEW_SLUG } from "@/lib/pacing/constants";

/** Pacing landing — Phase 1 routes to ITTT July. */
export default function PacingPage() {
  redirect(`/pacing/${ITTT_JULY_VIEW_SLUG}`);
}
