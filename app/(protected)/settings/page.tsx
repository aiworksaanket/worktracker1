import { redirect } from "next/navigation";

import { SETTINGS_SECTIONS } from "@/lib/settings/sections";

/** `/settings` opens the first subsection (no overview hub). */
export default function SettingsPage() {
  redirect(SETTINGS_SECTIONS[0]?.href ?? "/settings/campaign-pacing");
}
