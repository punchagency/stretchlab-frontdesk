import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, MapPin, Sparkles, X } from "lucide-react";
import {
  getFeatureSpotlights,
  recordSpotlightInteraction,
  submitFeatureSuggestion,
  type FeatureSpotlight,
  type FeatureSuggestionConfirmation,
} from "../../service/featureSpotlights";
import { getActiveAnnouncements } from "../../service/announcements";
import type { AnnouncementPopupData } from "../../types/announcements";
import { renderErrorToast, renderSuccessToast } from "../../utils/toast";
import { getUserInfo, hasRole } from "../../utils/user";

interface FeatureSpotlightHostProps {
  blocked?: boolean;
}

export const FeatureSpotlightHost: React.FC<FeatureSpotlightHostProps> = ({
  blocked = false,
}) => {
  const queryClient = useQueryClient();
  const userInfo = getUserInfo();
  const isIneligibleRole = hasRole(userInfo, [0, 1, 2]);
  const userKey = String(
    userInfo?.sub ?? userInfo?.email ?? userInfo?.username ?? "anon"
  );
  const queryKey = useMemo(
    () => ["feature-spotlights", "frontdesk", userKey] as const,
    [userKey]
  );

  const [queue, setQueue] = useState<FeatureSpotlight[]>([]);
  const [confirmation, setConfirmation] =
    useState<FeatureSuggestionConfirmation | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const viewedKeysRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const activeFeatureIdRef = useRef<string | null>(null);
  const pendingSuggestRef = useRef<Set<string>>(new Set());
  const userKeyRef = useRef(userKey);

  // Reset per-user state when the authenticated user changes in the same SPA session
  useEffect(() => {
    userKeyRef.current = userKey;
    initializedRef.current = false;
    viewedKeysRef.current = new Set();
    pendingSuggestRef.current.clear();
    setQueue([]);
    setConfirmation(null);
    setErrorMsg(null);
  }, [userKey]);

  const { data } = useQuery<FeatureSpotlight[]>({
    queryKey,
    queryFn: () => getFeatureSpotlights(),
    enabled: Boolean(userInfo) && !isIneligibleRole,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });

  // Subscribe reactively to AnnouncementHost's exact "frontdesk" cache key
  const {
    data: activeAnnouncements,
    isPending: announcementsPending,
    isError: announcementsError,
  } = useQuery<AnnouncementPopupData[]>({
    queryKey: ["active-announcements", "frontdesk", userKey],
    queryFn: () => getActiveAnnouncements("frontdesk"),
    enabled: Boolean(userInfo) && !isIneligibleRole,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const hasBlockingAnnouncement =
    (announcementsPending && !announcementsError) ||
    (Array.isArray(activeAnnouncements) && activeAnnouncements.length > 0);

  useEffect(() => {
    if (!data || initializedRef.current) return;
    initializedRef.current = true;
    setQueue(data);
  }, [data]);

  const current =
    !blocked && !hasBlockingAnnouncement && !isIneligibleRole
      ? queue[0] ?? null
      : null;

  useEffect(() => {
    activeFeatureIdRef.current = current?.feature_id ?? null;
  }, [current?.feature_id]);

  const resolveLocationIds = (item: FeatureSpotlight): number[] => {
    if (Array.isArray(item.location_ids) && item.location_ids.length > 0) {
      return item.location_ids;
    }
    if (Array.isArray(item.locations) && item.locations.length > 0) {
      return item.locations.map((l) => l.location_id);
    }
    return item.location_id ? [item.location_id] : [];
  };

  const resolveLocationNames = (item: FeatureSpotlight): string[] => {
    if (Array.isArray(item.locations) && item.locations.length > 0) {
      return item.locations
        .map((l) => l.location_name)
        .filter((name): name is string => Boolean(name));
    }
    return item.location_name ? [item.location_name] : [];
  };

  useEffect(() => {
    if (!current || confirmation) return;
    const key = `${current.feature_id}:${current.spotlight_version}`;
    if (viewedKeysRef.current.has(key)) return;
    viewedKeysRef.current.add(key);
    recordSpotlightInteraction(
      current.feature_id,
      "viewed",
      resolveLocationIds(current)
    ).catch(() => {
      // Non-blocking analytics call
    });
  }, [current, confirmation]);

  const advance = useCallback(
    (item: FeatureSpotlight, allLocationsForFeature = false) => {
      setErrorMsg(null);
      setConfirmation(null);
      const shouldKeep = (s: FeatureSpotlight) =>
        allLocationsForFeature
          ? s.feature_id !== item.feature_id
          : !(
              s.location_id === item.location_id &&
              s.feature_id === item.feature_id
            );
      setQueue((prev) => prev.filter(shouldKeep));
      queryClient.setQueryData<FeatureSpotlight[]>(queryKey, (old) =>
        old ? old.filter(shouldKeep) : old
      );
    },
    [queryClient, queryKey]
  );

  const handleDismiss = useCallback(() => {
    if (!current) return;
    const item = current;
    const locIds = resolveLocationIds(item);
    // Optimistically close immediately so the user never waits on tracking
    advance(item, true);
    recordSpotlightInteraction(item.feature_id, "dismissed", locIds).catch(
      () => {
        // Non-blocking dismissal tracking
      }
    );
  }, [current, advance]);

  // Body scroll lock & Escape key handler matching AnnouncementPopup
  useEffect(() => {
    if (!current) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmation) {
        advance(current, true);
      } else {
        handleDismiss();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [current, confirmation, advance, handleDismiss]);

  if (!current) return null;

  const handleSuggest = () => {
    if (pendingSuggestRef.current.has(current.feature_id)) return;
    const item = current;
    const locIds = resolveLocationIds(item);
    const requestUserKey = userKeyRef.current;
    pendingSuggestRef.current.add(item.feature_id);
    setErrorMsg(null);

    // Optimistically show confirmation immediately so the user does not wait
    setConfirmation({
      headline: "Thanks for sharing!",
      body: "We've flagged this feature for your studio leadership to explore.",
      subtext: "Your feedback helps us build stronger studios together.",
      cta: "Continue to StretchNote",
    });

    submitFeatureSuggestion(item.feature_id, locIds)
      .then((res) => {
        if (userKeyRef.current !== requestUserKey) return;
        if (activeFeatureIdRef.current !== item.feature_id) return;
        if (res.already_suggested) {
          renderSuccessToast(
            res.message || "You've already suggested this feature."
          );
          advance(item, true);
          return;
        }
        if ((res.suggested || res.impersonated) && res.confirmation) {
          setConfirmation(res.confirmation);
        }
      })
      .catch((err: any) => {
        if (userKeyRef.current !== requestUserKey) return;
        const status = err?.response?.status;
        const code = err?.response?.data?.code;
        const msg =
          err?.response?.data?.message ||
          "We couldn't save your suggestion. Please try again.";
        if (code === "feature_already_active") {
          renderSuccessToast(msg);
          if (activeFeatureIdRef.current === item.feature_id) {
            advance(item, true);
          }
          return;
        }
        if (
          status === 409 ||
          status === 404 ||
          code === "feature_unavailable" ||
          code === "ineligible_role"
        ) {
          if (activeFeatureIdRef.current === item.feature_id) {
            advance(item, true);
          }
          return;
        }
        if (status === 403 || code === "forbidden_location") {
          if (activeFeatureIdRef.current === item.feature_id) {
            advance(item, false);
          }
          return;
        }
        // Roll back optimistic confirmation on transient/server error so user can retry
        renderErrorToast(msg);
        if (activeFeatureIdRef.current === item.feature_id) {
          setConfirmation(null);
          setErrorMsg(msg);
        } else {
          // User already closed modal before error arrived: restore spotlight for retry
          setQueue((prev) =>
            prev.some((s) => s.feature_id === item.feature_id)
              ? prev
              : [item, ...prev]
          );
          queryClient.setQueryData<FeatureSpotlight[]>(queryKey, (old) =>
            old
              ? old.some((s) => s.feature_id === item.feature_id)
                ? old
                : [item, ...old]
              : [item]
          );
          setConfirmation(null);
          setErrorMsg(msg);
        }
      })
      .finally(() => {
        pendingSuggestRef.current.delete(item.feature_id);
      });
  };

  const modal = (
    <div
      className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/45 p-4"
      onClick={confirmation ? () => advance(current, true) : handleDismiss}
    >
      <div
        role="dialog"
        aria-modal={true}
        aria-labelledby="feature-spotlight-title"
        className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-neutral-tertiary overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full shrink-0 bg-primary-base" />

        <div className="p-6 space-y-4 overflow-y-auto">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-base/10 text-primary-base text-[10px] font-black uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                {current.eyebrow || "FEATURE SPOTLIGHT"}
              </span>
              {(() => {
                const names = resolveLocationNames(current);
                if (names.length === 0) return null;
                const label =
                  names.length === 1 ? names[0] : `${names.length} Studios`;
                return (
                  <span
                    title={names.join(", ")}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-quaternary text-grey-5 text-[10px] font-semibold"
                  >
                    <MapPin className="w-2.5 h-2.5" />
                    {label}
                  </span>
                );
              })()}
            </div>
            <button
              type="button"
              onClick={confirmation ? () => advance(current, true) : handleDismiss}
              className="p-1 rounded-xl text-grey-2 hover:text-dark-1 hover:bg-neutral-quaternary cursor-pointer transition-colors shrink-0"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {confirmation ? (
            <>
              <div className="flex items-center gap-3 pt-1">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h3
                  id="feature-spotlight-title"
                  className="text-lg font-extrabold text-dark-1 leading-snug"
                >
                  {confirmation.headline}
                </h3>
              </div>

              <div className="space-y-2 text-sm text-grey-5 leading-relaxed">
                <p className="font-bold text-dark-1">{confirmation.body}</p>
                {confirmation.subtext && (
                  <p className="text-xs text-grey-5">{confirmation.subtext}</p>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => advance(current, true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-primary-base hover:bg-primary-base/90 text-white text-sm font-extrabold cursor-pointer transition-colors"
                >
                  {confirmation.cta || "Continue to StretchNote"}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <h3
                  id="feature-spotlight-title"
                  className="text-lg font-extrabold text-dark-1 leading-snug"
                >
                  {current.headline}
                </h3>
                {current.subheadline && (
                  <p className="text-xs font-bold text-primary-base">
                    {current.subheadline}
                  </p>
                )}
              </div>

              <p className="text-sm text-dark-1/80 leading-relaxed">
                {current.body}
              </p>

              {current.prompt && (
                <div className="rounded-2xl bg-primary-base/[0.06] border border-primary-base/20 px-4 py-3 text-xs text-dark-1/80 leading-relaxed">
                  {current.prompt}
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-700 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-3 border-t border-neutral-tertiary/60">
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="px-4 py-2.5 rounded-xl border border-neutral-tertiary bg-neutral-quaternary/50 hover:bg-neutral-quaternary text-dark-1 text-xs font-extrabold cursor-pointer transition-colors"
                >
                  {current.secondary_cta || "Maybe Later"}
                </button>
                <button
                  type="button"
                  onClick={handleSuggest}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary-base hover:bg-primary-base/90 text-white text-xs font-extrabold cursor-pointer transition-colors"
                >
                  {current.primary_cta || "Suggest This Feature"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
};
