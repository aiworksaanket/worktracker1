/**
 * Database & domain types.
 *
 * Part 1 models the `profiles` table (auth + roles).
 * Part 2 adds the campaign foundation: `campaigns` plus the global library
 * tables (`tactics`, `regions`, `languages`, `nameplates`). Tracker tables
 * (stages, tasks, etc.) come in later phases.
 */

/** Application roles. Admin = full access, Team = limited access. */
export type Role = "admin" | "team";

/** A row in the `profiles` table, linked 1:1 to `auth.users.id`. */
export type Profile = {
  id: string;
  full_name: string | null;
  role: Role;
  created_at: string;
};

/**
 * Campaign lifecycle status.
 * - active: editable; included in Dashboard / Overall Pacing aggregations
 * - locked: "Inactive" — editable in Tracker/Builder; excluded from Dashboard aggregations
 * - archived: historical read-only; excluded from Dashboard aggregations
 */
export type CampaignStatus = "active" | "locked" | "archived";

/**
 * A campaign. `campaign_type` is stored as text for future flexibility even
 * though Version 1 only supports "P&S".
 */
export type Campaign = {
  id: string;
  name: string;
  campaign_type: string;
  start_date: string | null;
  end_date: string | null;
  status: CampaignStatus;
  /** When true, generateTimeline prepends Evergreen for this campaign only. */
  include_evergreen: boolean;
  /** When true, generateTimeline prepends Tactic Summary for this campaign only. */
  include_tactic_summary: boolean;
  copied_from_campaign_id: string | null;
  created_at: string;
};

/** Global tactic library row (e.g. Display, Demand Gen, YouTube). */
export type Tactic = {
  id: string;
  name: string;
  active: boolean;
  created_at: string;
};

/** Global region library row. */
export type Region = {
  id: string;
  name: string;
  active: boolean;
  created_at: string;
};

/** Global language library row (ISO-style `code`). */
export type Language = {
  id: string;
  code: string;
  active: boolean;
  created_at: string;
};

/** Global nameplate library row. */
export type Nameplate = {
  id: string;
  name: string;
  /** Tactic category: Display | Demand Gen | Social | YouTube | null */
  category: string | null;
  /** Optional audience segment, e.g. FamilyBuilders. Stored separately; legacy rows encode it in name as "[FamilyBuilders]". */
  audience: string | null;
  active: boolean;
  created_at: string;
};

/** Organizational bucket for nameplates. Not part of campaign structure. */
export type NameplateGroup = {
  id: string;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

/** Many-to-many membership of a nameplate in a group. */
export type NameplateGroupMember = {
  group_id: string;
  nameplate_id: string;
  created_at: string;
};

/** Which nameplate groups a campaign type offers in Campaign Builder. */
export type CampaignTypeNameplateGroup = {
  campaign_type_id: string;
  group_id: string;
  sort_order: number;
  created_at: string;
};

/** User-named Timeline reporting stream (festive/cultural). Not Tracker data. */
export type CampaignReportingStream = {
  id: string;
  campaign_id: string;
  name: string;
  enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type CampaignReportingStreamLanguage = {
  stream_id: string;
  language_id: string;
  created_at: string;
};

export type CampaignReportingStreamRegion = {
  stream_id: string;
  region_name: string;
  created_at: string;
};

export type CampaignReportingStreamTactic = {
  stream_id: string;
  tactic_id: string;
  created_at: string;
};

export type CampaignReportingStreamNameplate = {
  stream_id: string;
  nameplate_id: string;
  created_at: string;
};

export type TimelineTacticSummaryKind = "regular" | "festive";

export type CampaignTimelineTacticSummaryLine = {
  heading: string;
  date_label: string;
};

/** Saved Regular or Festive Tactic Summary lines for one campaign. */
export type CampaignTimelineTacticSummary = {
  id: string;
  campaign_id: string;
  kind: TimelineTacticSummaryKind;
  lines: CampaignTimelineTacticSummaryLine[];
  created_at: string;
  updated_at: string;
};

export type CampaignTimelineManualEdits = {
  campaign_id: string;
  manual_tactics: unknown[];
  tactic_order: unknown[];
  created_at: string;
  updated_at: string;
};

/** A campaign type (P&S, ITTT, Newcomer, …). */
export type CampaignType = {
  id: string;
  name: string;
  active: boolean;
  created_at: string;
};

/** A region/sub-region node belonging to a campaign type template. */
export type CampaignTypeRegion = {
  id: string;
  campaign_type_id: string;
  region_name: string;
  /** null = top-level region (no parent group label). */
  parent_region_name: string | null;
  sort_order: number;
  created_at: string;
};

/** Default language selected for a region in a campaign type template. */
export type CampaignTypeRegionLanguage = {
  id: string;
  campaign_type_region_id: string;
  language_id: string;
  created_at: string;
};

/** Default nameplate assigned to a (region, tactic, variant) triple in a campaign type template. */
export type CampaignTypeRegionTacticNameplate = {
  id: string;
  campaign_type_region_id: string;
  tactic_id: string;
  /** Creative variant, e.g. "Regular" | "Animated" | "Video" | "Carousel". Defaults to "Regular". */
  variant: string;
  nameplate_id: string;
  created_at: string;
};

/** Default language assigned to a (region, tactic, variant) triple in a campaign type template. */
export type CampaignTypeRegionTacticLanguage = {
  id: string;
  campaign_type_region_id: string;
  tactic_id: string;
  variant: string;
  language_id: string;
  created_at: string;
};

/** Execution status of a tracker item. Stored as text for future extensibility. */
export type TrackerItemStatus = "pending" | "approval_pending" | "live";

/**
 * Campaign + Tactic + Region (text) + Variant row.
 * region_name is stored as plain text — no FK to a regions table.
 * variant distinguishes creative sub-types within one tactic (e.g. Social Video vs Social Carousel).
 * Existing rows default to "Regular", preserving backward compatibility.
 */
export type CampaignStructure = {
  id: string;
  campaign_id: string;
  tactic_id: string;
  region_name: string;
  /** Creative variant. "Regular" for all non-Social tactics and legacy rows. */
  variant: string;
  created_at: string;
};

/** Join between a campaign_structure and a language. */
export type CampaignStructureLanguage = {
  id: string;
  campaign_structure_id: string;
  language_id: string;
  created_at: string;
};

/** Join between a campaign_structure and a nameplate. */
export type CampaignStructureNameplate = {
  id: string;
  campaign_structure_id: string;
  nameplate_id: string;
  created_at: string;
};

/**
 * One immutable history row written by a Postgres trigger after every
 * successful status change on a `campaign_tracker_items` row.
 */
export type TrackerHistory = {
  id: string;
  campaign_id: string;
  tracker_item_id: string;
  nameplate_id: string;
  language_id: string;
  old_status: string;
  new_status: string;
  changed_by: string | null;
  created_at: string;
};

/**
 * One execution-state row per (campaign_structure, nameplate, language).
 * campaign_structure_id scopes the item to a specific Region + Tactic.
 * campaign_id is kept as a denormalized convenience column.
 */
export type TrackerItem = {
  id: string;
  campaign_id: string;
  campaign_structure_id: string;
  nameplate_id: string;
  language_id: string;
  status: TrackerItemStatus;
  /** Eastern Canada calendar date (YYYY-MM-DD) when the item went live. */
  go_live_date: string | null;
  created_at: string;
  updated_at: string;
};

/** Pacing view tab (ITTT July, future Newcomer, …). */
export type PacingView = {
  id: string;
  slug: string;
  label: string;
  campaign_type: string;
  active: boolean;
  /**
   * Settings: show on Dashboard + Campaign Pacing UI.
   * Sync ignores this flag and continues when false.
   */
  show_pacing: boolean;
  created_at: string;
};

/** One synced Google Sheet campaign row. */
export type PacingCampaignRowDb = {
  id: string;
  pacing_view_id: string;
  tactic_id: string;
  external_row_key: string;
  campaign_name_raw: string;
  campaign_type: string;
  region_code: string;
  budget: number;
  amount_spent: number;
  flight_start: string | null;
  flight_end: string | null;
  pacing_pct: number | null;
  pacing_status: string;
  is_active: boolean;
  is_live: boolean;
  last_synced_at: string;
  raw_payload: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

/** Precomputed region rollup for tactic cards. */
export type PacingRegionRollupDb = {
  id: string;
  pacing_view_id: string;
  tactic_id: string;
  region_code: string;
  sort_order: number;
  campaign_count: number;
  total_budget: number;
  total_spent: number;
  total_expected: number;
  pacing_pct: number | null;
  under_count: number;
  on_count: number;
  over_count: number;
  computed_at: string;
};

export type PacingSyncRun = {
  id: string;
  pacing_view_id: string | null;
  status: string;
  rows_upserted: number;
  rows_deactivated: number;
  warnings: unknown;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
  triggered_by: string | null;
};

/** Sync state for a Campaign Status "never | pending | success | failed". */
export type CampaignStatusSheetSyncStatus =
  | "never"
  | "pending"
  | "success"
  | "failed";

/**
 * Per-campaign Google Sheet mapping + sync state (campaign_status_sheets).
 * The sheet is a client-facing OUTPUT; Tracker remains the status source of
 * truth. `structure_signature` is the hash of the Campaign Builder projection
 * the sheet was last built for — drift triggers the mismatch review flow.
 */
export type CampaignStatusSheetRow = {
  id: string;
  campaign_id: string;
  spreadsheet_id: string;
  spreadsheet_url: string | null;
  structure_signature: string | null;
  last_synced_at: string | null;
  last_sync_status: CampaignStatusSheetSyncStatus;
  last_sync_error: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * Campaign-type summary rollup — one row per pacing view. Computed during
 * sync (lib/pacing-sync/run-sync.ts); the Dashboard reads this table only
 * and never recalculates budget, spend, or pace-status counts itself.
 */
export type PacingViewRollupDb = {
  id: string;
  pacing_view_id: string;
  total_budget: number;
  amount_spent: number;
  campaign_spend_pct: number | null;
  campaign_count: number;
  under_count: number;
  on_count: number;
  over_count: number;
  last_sync_at: string | null;
  computed_at: string;
};

/**
 * Minimal Supabase `Database` shape consumed by the typed clients.
 * Extend the `Tables` map as new tables are added in later phases.
 */
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: {
          id: string;
          full_name?: string | null;
          role?: Role;
          created_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          role?: Role;
          created_at?: string;
        };
        Relationships: [];
      };
      campaigns: {
        Row: Campaign;
        Insert: {
          id?: string;
          name: string;
          campaign_type?: string;
          start_date?: string | null;
          end_date?: string | null;
          status?: CampaignStatus;
          include_evergreen?: boolean;
          include_tactic_summary?: boolean;
          copied_from_campaign_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          campaign_type?: string;
          start_date?: string | null;
          end_date?: string | null;
          status?: CampaignStatus;
          include_evergreen?: boolean;
          include_tactic_summary?: boolean;
          copied_from_campaign_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      tactics: {
        Row: Tactic;
        Insert: {
          id?: string;
          name: string;
          active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      regions: {
        Row: Region;
        Insert: {
          id?: string;
          name: string;
          active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      languages: {
        Row: Language;
        Insert: {
          id?: string;
          code: string;
          active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          code?: string;
          active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      nameplates: {
        Row: Nameplate;
        Insert: {
          id?: string;
          name: string;
          category?: string | null;
          audience?: string | null;
          active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          category?: string | null;
          audience?: string | null;
          active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      nameplate_groups: {
        Row: NameplateGroup;
        Insert: {
          id?: string;
          name: string;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      nameplate_group_members: {
        Row: NameplateGroupMember;
        Insert: {
          group_id: string;
          nameplate_id: string;
          created_at?: string;
        };
        Update: {
          group_id?: string;
          nameplate_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_type_nameplate_groups: {
        Row: CampaignTypeNameplateGroup;
        Insert: {
          campaign_type_id: string;
          group_id: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          campaign_type_id?: string;
          group_id?: string;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_structures: {
        Row: CampaignStructure;
        Insert: {
          id?: string;
          campaign_id: string;
          tactic_id: string;
          region_name: string;
          variant?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          campaign_id?: string;
          tactic_id?: string;
          region_name?: string;
          variant?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_structure_languages: {
        Row: CampaignStructureLanguage;
        Insert: {
          id?: string;
          campaign_structure_id: string;
          language_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          campaign_structure_id?: string;
          language_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_structure_nameplates: {
        Row: CampaignStructureNameplate;
        Insert: {
          id?: string;
          campaign_structure_id: string;
          nameplate_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          campaign_structure_id?: string;
          nameplate_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_tracker_items: {
        Row: TrackerItem;
        Insert: {
          id?: string;
          campaign_id: string;
          campaign_structure_id: string;
          nameplate_id: string;
          language_id: string;
          status?: TrackerItemStatus;
          go_live_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          campaign_id?: string;
          campaign_structure_id?: string;
          nameplate_id?: string;
          language_id?: string;
          status?: TrackerItemStatus;
          go_live_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      campaign_types: {
        Row: CampaignType;
        Insert: { id?: string; name: string; active?: boolean; created_at?: string };
        Update: { id?: string; name?: string; active?: boolean; created_at?: string };
        Relationships: [];
      };
      campaign_type_regions: {
        Row: CampaignTypeRegion;
        Insert: {
          id?: string;
          campaign_type_id: string;
          region_name: string;
          parent_region_name?: string | null;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          campaign_type_id?: string;
          region_name?: string;
          parent_region_name?: string | null;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_type_region_languages: {
        Row: CampaignTypeRegionLanguage;
        Insert: {
          id?: string;
          campaign_type_region_id: string;
          language_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          campaign_type_region_id?: string;
          language_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_type_region_tactic_nameplates: {
        Row: CampaignTypeRegionTacticNameplate;
        Insert: {
          id?: string;
          campaign_type_region_id: string;
          tactic_id: string;
          variant?: string;
          nameplate_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          campaign_type_region_id?: string;
          tactic_id?: string;
          variant?: string;
          nameplate_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_type_region_tactic_languages: {
        Row: CampaignTypeRegionTacticLanguage;
        Insert: {
          id?: string;
          campaign_type_region_id: string;
          tactic_id: string;
          variant?: string;
          language_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          campaign_type_region_id?: string;
          tactic_id?: string;
          variant?: string;
          language_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_tracker_history: {
        Row: TrackerHistory;
        Insert: {
          id?: string;
          campaign_id: string;
          tracker_item_id: string;
          nameplate_id: string;
          language_id: string;
          old_status: string;
          new_status: string;
          changed_by?: string | null;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      pacing_views: {
        Row: PacingView;
        Insert: {
          id?: string;
          slug: string;
          label: string;
          campaign_type: string;
          active?: boolean;
          show_pacing?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          label?: string;
          campaign_type?: string;
          active?: boolean;
          show_pacing?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      pacing_campaign_rows: {
        Row: PacingCampaignRowDb;
        Insert: {
          id?: string;
          pacing_view_id: string;
          tactic_id: string;
          external_row_key: string;
          campaign_name_raw: string;
          campaign_type: string;
          region_code: string;
          budget?: number;
          amount_spent?: number;
          flight_start?: string | null;
          flight_end?: string | null;
          pacing_pct?: number | null;
          pacing_status?: string;
          is_active?: boolean;
          is_live?: boolean;
          last_synced_at?: string;
          raw_payload?: Record<string, unknown> | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          pacing_view_id?: string;
          tactic_id?: string;
          external_row_key?: string;
          campaign_name_raw?: string;
          campaign_type?: string;
          region_code?: string;
          budget?: number;
          amount_spent?: number;
          flight_start?: string | null;
          flight_end?: string | null;
          pacing_pct?: number | null;
          pacing_status?: string;
          is_active?: boolean;
          is_live?: boolean;
          last_synced_at?: string;
          raw_payload?: Record<string, unknown> | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      pacing_region_rollups: {
        Row: PacingRegionRollupDb;
        Insert: {
          id?: string;
          pacing_view_id: string;
          tactic_id: string;
          region_code: string;
          sort_order?: number;
          campaign_count?: number;
          total_budget?: number;
          total_spent?: number;
          total_expected?: number;
          pacing_pct?: number | null;
          under_count?: number;
          on_count?: number;
          over_count?: number;
          computed_at?: string;
        };
        Update: {
          id?: string;
          pacing_view_id?: string;
          tactic_id?: string;
          region_code?: string;
          sort_order?: number;
          campaign_count?: number;
          total_budget?: number;
          total_spent?: number;
          total_expected?: number;
          pacing_pct?: number | null;
          under_count?: number;
          on_count?: number;
          over_count?: number;
          computed_at?: string;
        };
        Relationships: [];
      };
      pacing_sync_runs: {
        Row: PacingSyncRun;
        Insert: {
          id?: string;
          pacing_view_id?: string | null;
          status?: string;
          rows_upserted?: number;
          rows_deactivated?: number;
          warnings?: unknown;
          error_message?: string | null;
          started_at?: string;
          finished_at?: string | null;
          triggered_by?: string | null;
        };
        Update: {
          id?: string;
          pacing_view_id?: string | null;
          status?: string;
          rows_upserted?: number;
          rows_deactivated?: number;
          warnings?: unknown;
          error_message?: string | null;
          started_at?: string;
          finished_at?: string | null;
          triggered_by?: string | null;
        };
        Relationships: [];
      };
      pacing_view_rollups: {
        Row: PacingViewRollupDb;
        Insert: {
          id?: string;
          pacing_view_id: string;
          total_budget?: number;
          amount_spent?: number;
          campaign_spend_pct?: number | null;
          campaign_count?: number;
          under_count?: number;
          on_count?: number;
          over_count?: number;
          last_sync_at?: string | null;
          computed_at?: string;
        };
        Update: {
          id?: string;
          pacing_view_id?: string;
          total_budget?: number;
          amount_spent?: number;
          campaign_spend_pct?: number | null;
          campaign_count?: number;
          under_count?: number;
          on_count?: number;
          over_count?: number;
          last_sync_at?: string | null;
          computed_at?: string;
        };
        Relationships: [];
      };
      campaign_status_sheets: {
        Row: CampaignStatusSheetRow;
        Insert: {
          id?: string;
          campaign_id: string;
          spreadsheet_id: string;
          spreadsheet_url?: string | null;
          structure_signature?: string | null;
          last_synced_at?: string | null;
          last_sync_status?: CampaignStatusSheetSyncStatus;
          last_sync_error?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          campaign_id?: string;
          spreadsheet_id?: string;
          spreadsheet_url?: string | null;
          structure_signature?: string | null;
          last_synced_at?: string | null;
          last_sync_status?: CampaignStatusSheetSyncStatus;
          last_sync_error?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      campaign_reporting_streams: {
        Row: CampaignReportingStream;
        Insert: {
          id?: string;
          campaign_id: string;
          name: string;
          enabled?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          campaign_id?: string;
          name?: string;
          enabled?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      campaign_reporting_stream_languages: {
        Row: CampaignReportingStreamLanguage;
        Insert: {
          stream_id: string;
          language_id: string;
          created_at?: string;
        };
        Update: {
          stream_id?: string;
          language_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_reporting_stream_regions: {
        Row: CampaignReportingStreamRegion;
        Insert: {
          stream_id: string;
          region_name: string;
          created_at?: string;
        };
        Update: {
          stream_id?: string;
          region_name?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_reporting_stream_tactics: {
        Row: CampaignReportingStreamTactic;
        Insert: {
          stream_id: string;
          tactic_id: string;
          created_at?: string;
        };
        Update: {
          stream_id?: string;
          tactic_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_reporting_stream_nameplates: {
        Row: CampaignReportingStreamNameplate;
        Insert: {
          stream_id: string;
          nameplate_id: string;
          created_at?: string;
        };
        Update: {
          stream_id?: string;
          nameplate_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      campaign_timeline_tactic_summaries: {
        Row: CampaignTimelineTacticSummary;
        Insert: {
          id?: string;
          campaign_id: string;
          kind: TimelineTacticSummaryKind;
          lines?: CampaignTimelineTacticSummaryLine[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          campaign_id?: string;
          kind?: TimelineTacticSummaryKind;
          lines?: CampaignTimelineTacticSummaryLine[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      campaign_timeline_manual_edits: {
        Row: CampaignTimelineManualEdits;
        Insert: {
          campaign_id: string;
          manual_tactics?: unknown[];
          tactic_order?: unknown[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          campaign_id?: string;
          manual_tactics?: unknown[];
          tactic_order?: unknown[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      delete_campaign_cascade: {
        Args: { p_campaign_id: string };
        Returns: undefined;
      };
      delete_nameplate_cascade: {
        Args: { p_nameplate_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      user_role: Role;
      campaign_status: CampaignStatus;
    };
  };
}
