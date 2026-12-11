import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  clickAnnouncement,
  dismissAnnouncement,
  getActiveAnnouncements,
  markAnnouncementSeen,
  notifyAnnouncementOwner,
} from "../../service/announcements";
import { renderErrorToast, renderSuccessToast } from "../../utils/toast";
import { getUserInfo } from "../../utils/user";
import type {
  AnnouncementButton,
  AnnouncementButtonSlot,
  AnnouncementDismissVia,
  AnnouncementPopupData,
} from "../../types/announcements";
import { AnnouncementPopup } from "./AnnouncementPopup";

interface AnnouncementHostProps {
  blocked?: boolean;
}

const isSafeExternalUrl = (url?: string): url is string =>
  Boolean(url && /^https?:\/\//i.test(url.trim()));

const isSafeRoute = (url?: string): url is string =>
  Boolean(url && /^\/(?![/\\])/.test(url.trim()));

export const AnnouncementHost: React.FC<AnnouncementHostProps> = ({
  blocked = false,
}) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const userInfo = getUserInfo();
  const userKey = String(userInfo?.sub ?? userInfo?.email ?? userInfo?.username ?? "anon");
  const queryKey = useMemo(
    () => ["active-announcements", "frontdesk", userKey] as const,
    [userKey]
  );

  const [queue, setQueue] = useState<AnnouncementPopupData[]>([]);
  const [initialTotal, setInitialTotal] = useState(0);
  const [handledCount, setHandledCount] = useState(0);
  const [busy, setBusy] = useState<AnnouncementButtonSlot | null>(null);
  const seenIdsRef = useRef<Set<number>>(new Set());
  const initializedRef = useRef(false);

  const { data } = useQuery<AnnouncementPopupData[]>({
    queryKey,
    queryFn: () => getActiveAnnouncements("frontdesk"),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });

  useEffect(() => {
    if (!data || initializedRef.current) return;
    initializedRef.current = true;
    setQueue(data);
    setInitialTotal(data.length);
    setHandledCount(0);
  }, [data]);

  const current = !blocked ? queue[0] ?? null : null;

  useEffect(() => {
    if (!current) return;
    if (seenIdsRef.current.has(current.id)) return;
    seenIdsRef.current.add(current.id);
    markAnnouncementSeen(current.id, "frontdesk");
  }, [current]);

  const advance = (handledId: number) => {
    setQueue((prev) => prev.filter((item) => item.id !== handledId));
    setHandledCount((c) => c + 1);
    queryClient.setQueryData<AnnouncementPopupData[]>(queryKey, (old) =>
      old ? old.filter((item) => item.id !== handledId) : old
    );
  };

  if (!current) return null;

  const handleDismiss = (via: AnnouncementDismissVia) => {
    dismissAnnouncement(current.id, via, "frontdesk");
    advance(current.id);
  };

  const handleButton = async (
    which: AnnouncementButtonSlot,
    button: AnnouncementButton
  ) => {
    if (button.action === "notify_owner") {
      setBusy(which);
      try {
        const res = await notifyAnnouncementOwner(
          current.id,
          which,
          "frontdesk"
        );
        renderSuccessToast(res.message || "We've let your owner know.");
        advance(current.id);
      } catch (err: any) {
        const status = err?.response?.status;
        const msg =
          err?.response?.data?.message ||
          err?.response?.data?.error ||
          "Couldn't reach your owner right now. Please try again.";
        renderErrorToast(msg);
        if (status === 400 || status === 409) {
          advance(current.id);
        }
      } finally {
        setBusy(null);
      }
      return;
    }

    clickAnnouncement(current.id, which, "frontdesk");
    advance(current.id);

    if (button.action === "route" && isSafeRoute(button.url)) {
      navigate(button.url.trim());
    } else if (button.action === "link" && isSafeExternalUrl(button.url)) {
      if (button.new_tab === false) {
        window.location.assign(button.url.trim());
      } else {
        window.open(button.url.trim(), "_blank", "noopener,noreferrer");
      }
    }
  };

  return (
    <AnnouncementPopup
      announcement={current}
      busy={busy}
      onDismiss={handleDismiss}
      onButton={handleButton}
      queueIndex={handledCount}
      queueTotal={initialTotal}
    />
  );
};
