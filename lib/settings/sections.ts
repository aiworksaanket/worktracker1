/** Admin Settings subsections — one entry per product area. */
export type SettingsSection = {
  id: string;
  label: string;
  href: string;
  description: string;
};

export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    id: "campaign-pacing",
    label: "Campaign Pacing",
    href: "/settings/campaign-pacing",
    description: "Pacing view display names and Show Pacing visibility.",
  },
  {
    id: "campaign-timeline",
    label: "Campaign Timeline",
    href: "/settings/campaign-timeline",
    description: "Per-campaign Tactic Summary and Evergreen toggles (default OFF).",
  },
];

export function settingsSectionForPath(pathname: string): SettingsSection | null {
  return (
    SETTINGS_SECTIONS.find(
      (section) =>
        pathname === section.href || pathname.startsWith(`${section.href}/`)
    ) ?? null
  );
}
