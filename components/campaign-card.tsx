import Link from "next/link";

import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Campaign } from "@/types/database";

/** Formats an ISO date (YYYY-MM-DD) for display, or a dash when absent. */
function formatDate(date: string | null): string {
  return date ?? "—";
}

/**
 * Displays a single campaign as a shadcn card.
 *
 * Presentational only (no actions yet). Shows name, status, and start/end
 * dates. Tracker navigation / editing is added in a later phase. Reused by
 * `CampaignList`.
 */
export function CampaignCard({
  campaign,
  structureCount = 0,
}: {
  campaign: Campaign;
  structureCount?: number;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>{campaign.name}</span>
          <span className="rounded-full border px-2 py-0.5 text-xs font-normal capitalize text-muted-foreground">
            {campaign.status}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
        <div className="flex gap-6">
          <span>
            Start: <span className="text-foreground">{formatDate(campaign.start_date)}</span>
          </span>
          <span>
            End: <span className="text-foreground">{formatDate(campaign.end_date)}</span>
          </span>
        </div>
        <span>
          Structures:{" "}
          <span className="text-foreground font-medium">{structureCount}</span>
        </span>
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href={`/campaigns/${campaign.id}/builder`}>Builder V2</Link>}
        />
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href={`/campaigns/${campaign.id}/structure`}>Structure</Link>}
        />
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href={`/campaigns/${campaign.id}`}>Open Campaign</Link>}
        />
      </CardFooter>
    </Card>
  );
}
