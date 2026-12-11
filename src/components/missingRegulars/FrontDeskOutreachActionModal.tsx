import React, { useEffect, useState } from "react";
import {
  BellOff,
  CheckCircle2,
  Copy,
  Phone,
  RotateCcw,
  X,
} from "lucide-react";
import { FilterDropdown, Spinner } from "../shared";
import type { DeskStaffMember } from "../../service/clientActions";
import {
  ACTION_REASON_OPTIONS,
  type FrontDeskCreateWeekGridActionBody,
  type MissingRegular,
  type StudioFlexologist,
} from "../../types/weekGrid";
import { renderSuccessToast } from "../../utils/toast";

export type FrontDeskActionMode = "reached_out" | "snooze";

interface FrontDeskOutreachActionModalProps {
  regular: MissingRegular | null;
  initialMode: FrontDeskActionMode;
  flexologist: StudioFlexologist | null;
  flexologistName: string;
  weekStart: string;
  weekEnd: string;
  today: string;
  staffList: DeskStaffMember[];
  defaultStaffId: number | null;
  isSubmitting: boolean;
  isUndoing: boolean;
  onClose: () => void;
  onSubmit: (body: FrontDeskCreateWeekGridActionBody) => Promise<void>;
  onUndo: (actionId: number, staffId?: number | null) => Promise<void>;
}

const addDaysIso = (isoDate: string, days: number): string => {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

const clampSnoozeDate = (targetIso: string, todayIso: string): string => {
  const maxIso = addDaysIso(todayIso, 90);
  if (targetIso < todayIso) return todayIso;
  if (targetIso > maxIso) return maxIso;
  return targetIso;
};

export const FrontDeskOutreachActionModal: React.FC<
  FrontDeskOutreachActionModalProps
> = ({
  regular,
  initialMode,
  flexologist,
  flexologistName,
  weekStart,
  weekEnd,
  today,
  staffList,
  defaultStaffId,
  isSubmitting,
  isUndoing,
  onClose,
  onSubmit,
  onUndo,
}) => {
  const [mode, setMode] = useState<FrontDeskActionMode>(initialMode);
  const [reason, setReason] = useState<string>(
    ACTION_REASON_OPTIONS[initialMode][0].code
  );
  const [note, setNote] = useState<string>("");
  const [snoozeUntil, setSnoozeUntil] = useState<string>(() =>
    clampSnoozeDate(weekEnd || addDaysIso(today, 6), today)
  );
  const [selectedStaffId, setSelectedStaffId] = useState<string>("");

  useEffect(() => {
    if (!regular) return;
    setMode(initialMode);
    setReason(ACTION_REASON_OPTIONS[initialMode][0].code);
    setNote("");
    setSnoozeUntil(clampSnoozeDate(weekEnd || addDaysIso(today, 6), today));
  }, [regular, initialMode, weekEnd, today]);

  useEffect(() => {
    if (regular && !selectedStaffId) {
      const initialId =
        defaultStaffId != null
          ? String(defaultStaffId)
          : staffList[0]?.id
            ? String(staffList[0].id)
            : "";
      if (initialId) setSelectedStaffId(initialId);
    }
  }, [regular, defaultStaffId, staffList, selectedStaffId]);

  useEffect(() => {
    if (!regular) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [regular, onClose]);

  if (!regular) return null;

  const handleModeSwitch = (nextMode: FrontDeskActionMode) => {
    setMode(nextMode);
    setReason(ACTION_REASON_OPTIONS[nextMode][0].code);
  };

  const handleCopyPhone = () => {
    if (!regular.phone) return;
    navigator.clipboard?.writeText(regular.phone).then(() => {
      renderSuccessToast(`Copied ${regular.client_name}'s phone number.`);
    });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedStaffId = selectedStaffId ? Number(selectedStaffId) : null;

    const payload: FrontDeskCreateWeekGridActionBody = {
      action_type: mode,
      client_id: regular.client_id,
      client_name: regular.client_name,
      phone: regular.phone,
      location: regular.location,
      store_id: regular.store_id,
      week_start: weekStart,
      suggested_date: regular.suggested_date,
      suggested_time: regular.usual_time,
      reason,
      note: note.trim() || null,
      flexologist_name: flexologist?.name || flexologistName,
      flexologist_user_id: flexologist?.user_id ?? null,
      ...(parsedStaffId && Number.isFinite(parsedStaffId)
        ? { staff_id: parsedStaffId }
        : {}),
      ...(mode === "snooze" ? { snooze_until: snoozeUntil } : {}),
    };

    try {
      await onSubmit(payload);
      onClose();
    } catch {
      // Toast handled by mutation
    }
  };

  const handleUndoClick = async () => {
    if (!regular.outreach) return;
    const parsedStaffId = selectedStaffId ? Number(selectedStaffId) : null;
    try {
      await onUndo(
        regular.outreach.id,
        parsedStaffId && Number.isFinite(parsedStaffId) ? parsedStaffId : null
      );
      onClose();
    } catch {
      // Toast handled by mutation
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl border border-neutral-tertiary shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-primary-base to-[#2b6f7a] text-white flex items-start justify-between gap-3 sticky top-0 z-10">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold truncate">
              {regular.client_name}
            </h3>
            <p className="text-xs text-white/85 mt-0.5 truncate">
              Front Desk outreach for{" "}
              <span className="font-bold text-white">
                {flexologist?.full_name || flexologistName}
              </span>
              {regular.usual_weekday && regular.usual_time
                ? ` · Usually ${regular.usual_weekday} ${regular.usual_time}`
                : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/15 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-6 space-y-4">
          {/* Client Quick Info Strip */}
          <div className="p-3.5 rounded-2xl bg-neutral-quaternary/40 border border-neutral-tertiary space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-grey-5 font-medium">
                Last visit{" "}
                <strong className="text-dark-1">
                  {regular.days_since_last_visit}d ago
                </strong>{" "}
                ({regular.visits_90d} in 90d)
                {regular.membership_type ? ` · ${regular.membership_type}` : ""}
              </div>
              {regular.phone && (
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-neutral-tertiary text-primary-base font-bold hover:bg-primary-base/10 transition-colors cursor-pointer"
                >
                  <Phone className="w-3 h-3" />
                  <span>{regular.phone}</span>
                  <Copy className="w-3 h-3 opacity-70" />
                </button>
              )}
            </div>

            {regular.booking_habit && (
              <p className="text-[11px] text-grey-5">{regular.booking_habit}</p>
            )}

            {regular.reasons.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {regular.reasons.slice(0, 4).map((r, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-neutral-tertiary text-dark-1"
                  >
                    {r}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Existing Outreach Banner + Undo */}
          {regular.outreach && (
            <div className="p-3.5 rounded-2xl bg-primary-base/5 border border-primary-base/25 flex items-start justify-between gap-3">
              <div className="space-y-0.5 text-xs min-w-0">
                <p className="font-extrabold text-dark-1">
                  {regular.outreach.action_type === "reached_out"
                    ? `Marked as Reached Out${regular.outreach.desk_staff_name ? ` (${regular.outreach.desk_staff_name})` : ""}`
                    : regular.outreach.desk_status === "done"
                      ? `Front Desk Done${regular.outreach.desk_staff_name ? ` (${regular.outreach.desk_staff_name})` : ""}`
                      : regular.outreach.desk_status === "dismissed"
                        ? "Front Desk Dismissed"
                        : "Flagged for Front Desk"}
                </p>
                {regular.outreach.reason_label && (
                  <p className="text-grey-5">
                    Reason: {regular.outreach.reason_label}
                  </p>
                )}
                {regular.outreach.note && (
                  <p className="text-grey-5">Note: {regular.outreach.note}</p>
                )}
                {regular.outreach.desk_note && (
                  <p className="text-primary-base font-medium mt-0.5">
                    Desk note: {regular.outreach.desk_note}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={isUndoing}
                onClick={handleUndoClick}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-extrabold bg-white border border-neutral-tertiary text-dark-1 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 cursor-pointer shrink-0 disabled:opacity-50"
              >
                {isUndoing ? (
                  <Spinner className="w-3.5 h-3.5" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                Undo
              </button>
            </div>
          )}

          {/* Mode Selector: Reached Out vs Snooze */}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: "reached_out", label: "Log Reach-Out", icon: CheckCircle2 },
                { id: "snooze", label: "Snooze Client", icon: BellOff },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleModeSwitch(opt.id)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    active
                      ? "bg-primary-base text-white border-primary-base shadow-2xs"
                      : "bg-white text-grey-5 border-neutral-tertiary hover:bg-neutral-quaternary/60"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Front Desk Team Member Picker */}
          {staffList.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-dark-1 mb-1.5">
                Front Desk Team Member
              </label>
              <FilterDropdown
                value={selectedStaffId}
                options={staffList.map((s) => ({
                  value: String(s.id),
                  label: s.name,
                }))}
                onChange={setSelectedStaffId}
                showLabel={false}
                disableSort={false}
              />
            </div>
          )}

          {/* Reason Pills */}
          <div>
            <label className="block text-xs font-bold text-dark-1 mb-1.5">
              Reason
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ACTION_REASON_OPTIONS[mode].map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setReason(opt.code)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                    reason === opt.code
                      ? "bg-primary-base text-white border-primary-base"
                      : "bg-neutral-quaternary/40 text-dark-1 border-neutral-tertiary hover:bg-neutral-quaternary"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Snooze Date Presets + Input */}
          {mode === "snooze" && (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-dark-1">
                Hide Until
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  {
                    label: "End of this week",
                    date: clampSnoozeDate(
                      weekEnd || addDaysIso(today, 6),
                      today
                    ),
                  },
                  {
                    label: "2 weeks",
                    date: clampSnoozeDate(addDaysIso(today, 14), today),
                  },
                  {
                    label: "1 month",
                    date: clampSnoozeDate(addDaysIso(today, 30), today),
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setSnoozeUntil(preset.date)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                      snoozeUntil === preset.date
                        ? "bg-primary-base/10 text-primary-base border-primary-base/40"
                        : "bg-white text-grey-5 border-neutral-tertiary hover:bg-neutral-quaternary/50"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <input
                type="date"
                min={today}
                max={addDaysIso(today, 90)}
                value={snoozeUntil}
                onChange={(e) => setSnoozeUntil(e.target.value)}
                required
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-tertiary text-dark-1 focus:outline-none focus:ring-1 focus:ring-primary-base focus:border-primary-base"
              />
            </div>
          )}

          {/* Note */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-dark-1">
                Note (optional)
              </label>
              <span className="text-[11px] text-grey-5">{note.length}/500</span>
            </div>
            <textarea
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                mode === "reached_out"
                  ? "e.g. Called and texted open Thu 11 AM slot."
                  : "e.g. Traveling until next month."
              }
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-tertiary text-dark-1 placeholder:text-grey-5 focus:outline-none focus:ring-1 focus:ring-primary-base focus:border-primary-base resize-none"
            />
            <p className="text-[11px] text-grey-5 mt-1">
              Visible to {flexologist?.full_name || flexologistName} on their StretchNote Week Grid.
            </p>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-neutral-tertiary/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-neutral-quaternary hover:bg-neutral-quaternary/80 text-dark-1 text-xs font-extrabold border border-neutral-tertiary transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-primary-base hover:bg-primary-base/90 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting && <Spinner className="w-4 h-4" />}
              {mode === "reached_out" ? "Save Reach-Out" : "Snooze Regular"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
