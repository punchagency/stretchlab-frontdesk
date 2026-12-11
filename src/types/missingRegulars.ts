export type DeskHandoffStatus = "open" | "done" | "dismissed";

export interface DeskNextBooking {
  date: string;
  start_time: string | null;
  flexologist: string | null;
}

export interface DeskMissingRegularItem {
  id: number;
  action_type: "desk_handoff";
  client_id?: string | null;
  clubready_user_id?: string | null;
  client_name: string;
  client_key?: string | null;
  phone: string | null;
  location: string | null;
  store_id: string | null;
  flexologist_user_id: number | null;
  flexologist_name: string | null;
  week_start: string | null;
  suggested_date: string | null;
  suggested_time: string | null;
  reason: string | null;
  reason_label: string | null;
  note: string | null;
  desk_status: DeskHandoffStatus;
  desk_handled_by: number | null;
  desk_staff_id: number | null;
  desk_staff_name: string | null;
  desk_handled_at: string | null;
  desk_note: string | null;
  created_at: string;
  updated_at: string;
  booked_since_handoff: boolean;
  next_booking: DeskNextBooking | null;
}

export interface DeskMissingRegularCounts {
  total: number;
  open: number;
  done: number;
  dismissed: number;
  booked_since_handoff: number;
}

export interface DeskMissingRegularsResponse {
  status: "success";
  filter: DeskHandoffStatus | "all";
  days: number;
  counts: DeskMissingRegularCounts;
  items: DeskMissingRegularItem[];
}

export interface UpdateDeskHandoffPayload {
  desk_status: DeskHandoffStatus;
  desk_note?: string | null;
  staff_id?: number | null;
}
