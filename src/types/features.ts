export type FeatureKey =
  | "ai_programming"
  | "observations"
  | "ai_profile_building"
  | "auto_session_number"
  | "note_cutoff"
  | "studio_timezones"
  | "review_subscription"
  | "flexologist_week_grid"
  | "missing_regulars"
  | "flexologist_shifts"
  | "rowhouse_coach_card"
  | "launch_popups"
  | "handoff_brief"
  | "intake_conversion_details"
  | (string & {});

export type FeatureVia = "all" | "user" | "business" | "location";

export interface FeatureLocation {
  id: number;
  name: string | null;
  normalized_name: string;
}

export interface FeatureDetail {
  via: FeatureVia;
  released_to_all: boolean;
  all_my_locations: boolean;
  locations: FeatureLocation[];
}

export interface FeaturesMeResponse {
  status: "success" | "error";
  features: string[];
  details: Record<string, FeatureDetail>;
  checked_at?: string;
  refresh_seconds?: number;
}
