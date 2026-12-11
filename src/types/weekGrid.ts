import type { DeskHandoffStatus } from "./missingRegulars";

export type WeekGridActionType = "snooze" | "reached_out" | "desk_handoff";
export type ShiftSource = "override" | "manual" | "inferred" | "bookings_only";

export interface StudioFlexologist {
  name: string;
  user_id: number | null;
  full_name: string;
  email: string | null;
  locations: string[];
  store_ids: string[];
  has_upcoming: boolean;
}

export interface CoveredLocation {
  location_id: string | null;
  location_name: string | null;
  normalized_location_name: string | null;
}

export interface FrontDeskFlexologistsResponse {
  status: "success";
  data: {
    flexologists: StudioFlexologist[];
    locations: CoveredLocation[];
  };
}

export interface InferredShift {
  start: string;
  end: string;
  start_minutes: number;
  end_minutes: number;
  source: ShiftSource;
  sample_days: number;
  note?: string | null;
}

export interface OpenSlot {
  start_time: string;
  end_time: string;
  start_minutes: number;
  end_minutes: number;
  duration_mins: number;
}

export interface GridBooking {
  booking_id: string | null;
  date: string;
  start_time: string | null;
  end_time: string | null;
  start_minutes: number | null;
  end_minutes: number | null;
  duration_mins: number;
  client_id: string | null;
  client_name: string | null;
  phone: string | null;
  workout_type: string | null;
  location: string | null;
  location_name: string | null;
  status: string;
  first_timer: boolean;
  group_booking: boolean;
  flexologist: string | null;
  source: string;
}

export interface GridCancellation {
  booking_id: string | null;
  date: string;
  start_time: string | null;
  end_time: string | null;
  start_minutes: number | null;
  end_minutes: number | null;
  duration_mins: number;
  client_id: string | null;
  client_name: string | null;
  workout_type: string | null;
  event: string;
  status: string | null;
  status_group:
    | "late_cancel"
    | "policy_cancel"
    | "admin_cancel"
    | "reschedule"
    | null;
  logged_at: string | null;
  logged_by: string | null;
  rebooked_this_week: boolean;
  source: "booking_events" | "booking_history";
}

export interface MissingRegularOutreach {
  id: number;
  action_type: "reached_out" | "desk_handoff";
  reason: string | null;
  reason_label: string | null;
  note: string | null;
  desk_status: DeskHandoffStatus | null;
  desk_staff_id: number | null;
  desk_staff_name: string | null;
  desk_handled_at: string | null;
  desk_note: string | null;
  created_at: string;
}

export interface MissingRegular {
  client_id: string | null;
  client_name: string;
  phone: string | null;
  membership_type: string | null;
  placement:
    | "slot"
    | "flexible"
    | "slot_taken"
    | "missed_earlier_this_week"
    | "outside_shift";
  urgency: "high" | "medium" | "low";
  reasons: string[];
  suggested_date: string | null;
  usual_weekday: string | null;
  usual_time: string | null;
  usual_start_minutes: number | null;
  usual_end_minutes: number | null;
  usual_duration_mins: number;
  sessions_per_visit: number;
  visits_90d: number;
  cadence_days: number | null;
  cadence_label: string | null;
  last_visit_date: string;
  days_since_last_visit: number;
  booking_habit: string | null;
  books_ahead_days: number | null;
  likely_not_booked_yet: boolean;
  cancelled_this_week: GridCancellation | null;
  slot_conflict: {
    client_name: string | null;
    start_time: string | null;
    end_time: string | null;
  } | null;
  credits_at_risk: number | null;
  credits_left: number | null;
  credits_period_end: string | null;
  churn_band: "high" | "watch" | "low" | null;
  location: string | null;
  store_id: string | null;
  outreach: MissingRegularOutreach | null;
}

export interface BookedElsewhere {
  client_id: string | null;
  client_name: string;
  date: string;
  start_time: string | null;
  other_flexologist: string | null;
  usual_weekday: string | null;
  usual_time: string | null;
}

export interface SnoozedRegular {
  action_id: number;
  client_id: string | null;
  client_name: string;
  phone: string | null;
  reason: string | null;
  reason_label: string | null;
  note: string | null;
  snooze_until: string | null;
  usual_weekday: string | null;
  usual_time: string | null;
  last_visit_date: string;
  desk_staff_id: number | null;
  desk_staff_name: string | null;
  created_at: string;
}

export interface WeekDay {
  date: string;
  weekday: string;
  is_today: boolean;
  is_past: boolean;
  inferred_shift: InferredShift | null;
  shift_source?: ShiftSource | null;
  day_off?: boolean;
  bookings: GridBooking[];
  cancellations: GridCancellation[];
  open_slots: OpenSlot[];
  missing_slot_suggestions: MissingRegular[];
}

export interface WeekGridSummary {
  total_bookings: number;
  total_open_slots: number;
  total_cancellations: number;
  regulars_total: number;
  regulars_booked: number;
  missing_slot_count: number;
  missing_flexible_count: number;
  missing_total: number;
  booked_elsewhere_count: number;
  snoozed_count?: number;
  reached_out_count?: number;
  desk_handoff_open_count?: number;
}

export interface WeekGridResponse {
  status: "success";
  week_start: string;
  week_end: string;
  today: string;
  flexologist: string | null;
  location: string | null;
  read_at: string | null;
  stale: boolean;
  missing_regulars_enabled?: boolean;
  summary: WeekGridSummary;
  days: WeekDay[];
  missing_this_week: MissingRegular[];
  booked_elsewhere: BookedElsewhere[];
  snoozed?: SnoozedRegular[];
}

export interface FrontDeskCreateWeekGridActionBody {
  action_type: WeekGridActionType;
  client_id?: string | null;
  client_name: string;
  phone?: string | null;
  location?: string | null;
  store_id?: string | null;
  week_start?: string;
  suggested_date?: string | null;
  suggested_time?: string | null;
  reason?: string | null;
  note?: string | null;
  snooze_until?: string;
  flexologist_name?: string;
  flexologist_user_id?: number | null;
  staff_id?: number | null;
}

export const ACTION_REASON_OPTIONS: Record<
  "reached_out" | "snooze",
  { code: string; label: string }[]
> = {
  reached_out: [
    { code: "texted", label: "Texted client" },
    { code: "called", label: "Called client" },
    { code: "in_person", label: "Spoke in studio" },
    { code: "left_voicemail", label: "Left voicemail" },
    { code: "other", label: "Other" },
  ],
  snooze: [
    { code: "traveling", label: "Traveling / out of town" },
    { code: "injured", label: "Injured / recovering" },
    { code: "already_spoke", label: "Already spoke with client" },
    { code: "taking_break", label: "Taking a break" },
    { code: "other", label: "Other" },
  ],
};
