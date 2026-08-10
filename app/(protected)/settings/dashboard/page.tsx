import { redirect } from "next/navigation";

/** Legacy route — Dashboard settings were removed. */
export default function LegacyDashboardSettingsPage() {
  redirect("/settings/campaign-pacing");
}
