import { redirect } from "next/navigation";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { listVisiblePacingViews } from "@/lib/pacing/visibility";
import { createClient } from "@/lib/supabase/server";

/**
 * Pacing landing — redirect to the first view with Show Pacing ON.
 * If none are visible (all OFF in Settings), show an empty state.
 */
export default async function PacingPage() {
  const supabase = await createClient();
  const views = await listVisiblePacingViews(supabase);
  const first = views[0];

  if (first) {
    redirect(`/pacing/${first.slug}`);
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Campaign Pacing" />
      <main className="mx-auto max-w-[1100px] px-8 py-6">
        <EmptyState
          title="No pacing views visible"
          description="All pacing views are hidden in Settings. An admin can turn Show Pacing ON for a view to display it here."
        />
      </main>
    </div>
  );
}
