import { api } from "./api";
import type {
  AnnouncementApp,
  AnnouncementButtonSlot,
  AnnouncementDismissVia,
  AnnouncementPopupData,
  NotifyOwnerResponse,
} from "../types/announcements";

export const getActiveAnnouncements = async (
  app: AnnouncementApp
): Promise<AnnouncementPopupData[]> => {
  const res = await api.get<{ status: string; data: AnnouncementPopupData[] }>(
    "/announcements/active",
    { params: { app } }
  );
  return Array.isArray(res.data?.data) ? res.data.data : [];
};

export const markAnnouncementSeen = (id: number, app: AnnouncementApp) => {
  void api
    .post(`/announcements/${id}/seen`, {}, { params: { app } })
    .catch(() => {});
};

export const dismissAnnouncement = (
  id: number,
  button: AnnouncementDismissVia,
  app: AnnouncementApp
) => {
  void api
    .post(`/announcements/${id}/dismiss`, { button }, { params: { app } })
    .catch(() => {});
};

export const clickAnnouncement = (
  id: number,
  button: AnnouncementButtonSlot,
  app: AnnouncementApp
) => {
  void api
    .post(`/announcements/${id}/click`, { button }, { params: { app } })
    .catch(() => {});
};

export const notifyAnnouncementOwner = async (
  id: number,
  button: AnnouncementButtonSlot,
  app: AnnouncementApp
): Promise<NotifyOwnerResponse> => {
  const res = await api.post<NotifyOwnerResponse>(
    `/announcements/${id}/notify-owner`,
    { button },
    { params: { app } }
  );
  return res.data;
};
