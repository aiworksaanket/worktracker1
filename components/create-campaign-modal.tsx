"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { CampaignForm } from "@/components/campaign-form";
import type { Campaign, CampaignType } from "@/types/database";

/**
 * "Create Campaign" trigger + modal.
 *
 * Owns the dialog open/close state and hosts the reusable `CampaignForm`.
 * Version 1 only supports creating by copying an existing campaign; the form
 * handles the empty-state messaging. Closing on success is driven by the
 * form's `onSuccess` callback.
 */
export function CreateCampaignModal({
  campaigns,
  campaignTypes,
}: {
  campaigns: Campaign[];
  campaignTypes: CampaignType[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button type="button" variant="outline" size="sm">
            Create Campaign
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Campaign</DialogTitle>
          <DialogDescription>
            Create a new campaign. Select a campaign type to load its default template.
          </DialogDescription>
        </DialogHeader>
        <CampaignForm
          campaigns={campaigns}
          campaignTypes={campaignTypes}
          onSuccess={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
