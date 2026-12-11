import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type {
  AnnouncementButton,
  AnnouncementButtonSlot,
  AnnouncementDismissVia,
  AnnouncementPopupData,
} from "../../types/announcements";

export interface AnnouncementPopupProps {
  announcement: AnnouncementPopupData;
  busy?: AnnouncementButtonSlot | null;
  onDismiss?: (via: AnnouncementDismissVia) => void;
  onButton?: (which: AnnouncementButtonSlot, button: AnnouncementButton) => void;
  preview?: boolean;
  queueIndex?: number;
  queueTotal?: number;
}

const DEFAULT_ACCENT = "#368591";
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

const SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
};

const getReadableTextColor = (hex: string): string => {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65 ? "#111827" : "#FFFFFF";
};

const hexToRgba = (hex: string, alpha: number): string => {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export const AnnouncementPopup: React.FC<AnnouncementPopupProps> = ({
  announcement,
  busy = null,
  onDismiss,
  onButton,
  preview = false,
  queueIndex,
  queueTotal,
}) => {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [announcement.image_url, announcement.id]);

  const accent =
    announcement.accent_color && HEX_RE.test(announcement.accent_color)
      ? announcement.accent_color
      : DEFAULT_ACCENT;
  const primaryTextColor = getReadableTextColor(accent);
  const sizeClass = SIZE_CLASSES[announcement.size || "md"] || SIZE_CLASSES.md;
  const isBusy = Boolean(busy);
  const canDismiss = announcement.show_close_icon || announcement.close_on_backdrop;

  useEffect(() => {
    if (preview) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isBusy && canDismiss && onDismiss) {
        onDismiss(announcement.show_close_icon ? "x" : "backdrop");
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    preview,
    isBusy,
    canDismiss,
    onDismiss,
    announcement.show_close_icon,
  ]);

  const handleActionClick = (
    which: AnnouncementButtonSlot,
    btn: AnnouncementButton
  ) => {
    if (isBusy) return;
    if (btn.action === "close") {
      onDismiss?.(which);
      return;
    }
    onButton?.(which, btn);
  };

  const hasButtons = Boolean(
    announcement.primary_button || announcement.secondary_button
  );

  const card = (
    <div
      role={preview ? undefined : "dialog"}
      aria-modal={preview ? undefined : true}
      aria-labelledby={`announcement-title-${announcement.id}`}
      onClick={(e) => e.stopPropagation()}
      className={`relative w-full ${sizeClass} bg-white rounded-2xl shadow-2xl border border-gray-200/90 overflow-hidden flex flex-col ${
        preview ? "" : "max-h-[90vh]"
      }`}
    >
      <div className="h-1.5 w-full shrink-0" style={{ backgroundColor: accent }} />

      {announcement.image_url && !imageFailed && (
        <div className="relative w-full max-h-52 overflow-hidden bg-gray-100 shrink-0">
          <img
            src={announcement.image_url}
            alt={announcement.title || "Announcement"}
            onError={() => setImageFailed(true)}
            className="w-full h-full max-h-52 object-cover"
          />
          {announcement.show_close_icon && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onDismiss?.("x")}
              aria-label="Close announcement"
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          )}
        </div>
      )}

      <div className="p-5 sm:p-6 overflow-y-auto space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {announcement.badge && (
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide"
                  style={{
                    backgroundColor: hexToRgba(accent, 0.12),
                    color: accent,
                    border: `1px solid ${hexToRgba(accent, 0.25)}`,
                  }}
                >
                  {announcement.badge}
                </span>
              )}
              {typeof queueIndex === "number" &&
                typeof queueTotal === "number" &&
                queueTotal > 1 && (
                  <span className="text-[11px] font-semibold text-gray-400 tabular-nums">
                    {queueIndex + 1} of {queueTotal}
                  </span>
                )}
            </div>

            <h2
              id={`announcement-title-${announcement.id}`}
              className="text-lg sm:text-xl font-bold text-gray-900 leading-snug break-words"
            >
              {announcement.title || "Untitled announcement"}
            </h2>
          </div>

          {announcement.show_close_icon &&
            (!announcement.image_url || imageFailed) && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onDismiss?.("x")}
                aria-label="Close announcement"
                className="w-8 h-8 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            )}
        </div>

        {announcement.body && (
          <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line break-words">
            {announcement.body}
          </p>
        )}
      </div>

      {hasButtons && (
        <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-1 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 shrink-0">
          {announcement.secondary_button && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                handleActionClick("secondary", announcement.secondary_button!)
              }
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {busy === "secondary" && (
                <span className="w-3.5 h-3.5 rounded-full border-2 border-gray-400 border-t-transparent animate-spin" />
              )}
              <span>{announcement.secondary_button.label}</span>
            </button>
          )}

          {announcement.primary_button && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                handleActionClick("primary", announcement.primary_button!)
              }
              style={{
                backgroundColor: accent,
                color: primaryTextColor,
              }}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {busy === "primary" && (
                <span
                  className="w-3.5 h-3.5 rounded-full border-2 border-t-transparent animate-spin"
                  style={{ borderColor: primaryTextColor, borderTopColor: "transparent" }}
                />
              )}
              <span>{announcement.primary_button.label}</span>
              {announcement.primary_button.action === "link" && !busy && (
                <svg
                  className="w-3.5 h-3.5 opacity-85"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M15 3h6v6" />
                  <path d="M10 14 21 3" />
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                </svg>
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (preview) return card;

  const overlay = (
    <div
      className="fixed inset-0 z-[10050] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      onClick={() => {
        if (!isBusy && announcement.close_on_backdrop) {
          onDismiss?.("backdrop");
        }
      }}
    >
      {card}
    </div>
  );

  if (typeof document === "undefined") return overlay;
  return createPortal(overlay, document.body);
};
