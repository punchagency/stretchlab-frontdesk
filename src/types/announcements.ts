export type AnnouncementSize = "sm" | "md" | "lg";
export type AnnouncementApp = "admin" | "stretchnote" | "frontdesk";
export type AnnouncementAction = "close" | "link" | "route" | "notify_owner";
export type AnnouncementButtonSlot = "primary" | "secondary";
export type AnnouncementDismissVia = "x" | "backdrop" | "primary" | "secondary";

export interface AnnouncementButton {
  label: string;
  action: AnnouncementAction;
  url?: string;
  new_tab?: boolean;
}

export interface AnnouncementPopupData {
  id: number;
  title: string;
  body: string;
  badge: string | null;
  image_url: string | null;
  accent_color: string | null;
  size: AnnouncementSize;
  show_close_icon: boolean;
  close_on_backdrop: boolean;
  primary_button: AnnouncementButton | null;
  secondary_button: AnnouncementButton | null;
  priority: number;
}

export interface NotifyOwnerResponse {
  status: string;
  notified: boolean;
  already_notified_at?: string;
  impersonated?: boolean;
  message: string;
}
