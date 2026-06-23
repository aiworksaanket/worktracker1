import { CampaignCard } from "@/components/campaign-card";
import type { Campaign } from "@/types/database";

/**
 * Renders the list of campaigns, or an empty state when there are none.
 *
 * Presentational and reusable — data is fetched by the parent (server) and
 * passed in. No create/edit logic here.
 */
export function CampaignList({
  campaigns,
  structureCounts = {},
}: {
  campaigns: Campaign[];
  structureCounts?: Record<string, number>;
}) {
  if (campaigns.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        No campaigns yet.
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {campaigns.map((campaign) => (
        <CampaignCard
          key={campaign.id}
          campaign={campaign}
          structureCount={structureCounts[campaign.id] ?? 0}
        />
      ))}
    </div>
  );
}
