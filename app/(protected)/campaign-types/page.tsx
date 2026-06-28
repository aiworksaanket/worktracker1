import { redirect } from "next/navigation";

/**
 * The standalone Campaign Types list page has been merged into the
 * Campaign Builder workspace. Redirect any existing bookmarks / links.
 */
export default function CampaignTypesPage() {
  redirect("/campaign-builder");
}
