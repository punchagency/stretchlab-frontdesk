import React from "react";
import {
  User,
  Copy,
  Check,
  AlertTriangle,
  Eye,
  Loader2,
  MessageSquare,
  MapPin,
  Clock,
  Sparkles,
  Undo2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  ShieldAlert,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  ClientActionRow,
  ActionEntry,
  SkipActionKind,
  SkipEntry,
  SkipReasonOption,
  getDeskStaff,
  isRowCompleted,
  getRowPendingActionsCount,
} from "../../service/clientActions";
import { ActionBadgeChip, MustGetChip } from "./ActionBadgeChip";
import { HandoffBriefSection } from "./HandoffBriefSection";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../ui/tooltip";
import { getUserInfo } from "../../utils/user";

export interface ClientArrivalCardProps {
  row: ClientActionRow;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onGoalClick: (row: ClientActionRow) => void;
  onToggleFollowUp: (row: ClientActionRow) => void;
  onOpenNoteDrawer: (row: ClientActionRow) => void;
  onLogMaps?: (row: ClientActionRow) => void;
  onLogBookNext?: (row: ClientActionRow, count?: number) => void;
  onUndoAction?: (entry: ActionEntry) => void;
  skipReasons?: Partial<Record<SkipActionKind, SkipReasonOption[]>>;
  onSkipAction?: (
    row: ClientActionRow,
    action: SkipActionKind,
    reason: string,
    note?: string
  ) => void;
  onUndoSkip?: (skip: SkipEntry) => void;
  isLoggingAction?: boolean;
  isSkippingAction?: boolean;
  undoingEntryId?: number | null;
  undoingSkipId?: number | null;
  isFetchingActions?: boolean;
  isToggling: boolean;
  copiedId: string | null;
  onCopyId: (id: string, e: React.MouseEvent) => void;
  formatUtcDateTime: (stamp?: string | null) => string;
}

const getInitials = (name?: string | null) => {
  if (!name) return "??";
  const parts = name.trim().split(" ");
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
};

const formatUtcTime = (stamp?: string | null) => {
  if (!stamp) return "";
  try {
    const d = new Date(stamp.endsWith("Z") ? stamp : stamp + "Z");
    return d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return stamp;
  }
};

const formatGoalSource = (source?: string | null): string => {
  if (!source) return "";
  switch (source) {
    case "intake":
      return "intake form";
    case "note":
      return "session note";
    case "front_desk":
      return "front desk";
    default:
      return source.replace(/_/g, " ");
  }
};

const ActionsTakenList: React.FC<{
  actions?: ActionEntry[] | null;
  onUndoAction?: (entry: ActionEntry) => void;
  undoingEntryId?: number | null;
  isFetchingActions?: boolean;
}> = ({ actions, onUndoAction, undoingEntryId, isFetchingActions }) => {
  if (!actions || actions.length === 0) return null;

  const { data: deskStaffResponse } = useQuery({
    queryKey: ["frontdesk-staff"],
    queryFn: () => getDeskStaff(),
    staleTime: 5 * 60 * 1000,
  });
  const staffList = deskStaffResponse?.data?.staff || [];
  const defaultStaffId = deskStaffResponse?.data?.default_staff_id;
  const defaultStaff = staffList.find((s) => s.id === defaultStaffId);
  const userInfo = getUserInfo();

  return (
    <div className="mt-2 pt-2 border-t border-neutral-tertiary/60 flex flex-wrap items-center gap-1.5">
      <span className="text-[10px] font-black uppercase tracking-wider text-grey-5 mr-0.5 shrink-0">
        Logged:
      </span>
      {actions.map((entry) => {
        const isUndoable =
          entry.action === "maps" ||
          entry.action === "book_next" ||
          entry.action === "intake_form";
        const timeStr = entry.done_at ? formatUtcTime(entry.done_at) : "";
        const matchedStaff = entry.staff_id
          ? staffList.find((s) => s.id === entry.staff_id)
          : null;
        const staffName =
          entry.staff_name ||
          matchedStaff?.name ||
          matchedStaff?.email ||
          (entry.done_by_name && !/^\s*desk\s*$/i.test(entry.done_by_name)
            ? entry.done_by_name
            : (defaultStaff?.name ||
               defaultStaff?.email ||
               userInfo?.name ||
               userInfo?.email ||
               "Front Desk"));
        const checkStatus = entry.check?.status || "pending";

        let statusBadge = null;
        if (checkStatus === "confirmed") {
          statusBadge = (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
              <Check className="w-2.5 h-2.5" /> Confirmed
            </span>
          );
        } else if (checkStatus === "partial") {
          const bkEvidence = entry.action === "book_next" ? (entry.check?.evidence as any) : null;
          const found = bkEvidence?.found ?? 0;
          const needed = bkEvidence?.needed;
          const partialText = needed != null ? `Booked ${found} of ${needed}` : `Booked ${found}`;
          statusBadge = (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
              {partialText}
            </span>
          );
        } else if (checkStatus === "needs_detail") {
          statusBadge = (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-900 border border-purple-300">
              Needs detail
            </span>
          );
        } else if (checkStatus === "pending") {
          statusBadge = (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
              Checking…
            </span>
          );
        } else if (checkStatus === "not_confirmed") {
          statusBadge = (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-50 text-rose-800 border border-rose-300">
              Not Confirmed
            </span>
          );
        } else if (checkStatus === "cant_check") {
          statusBadge = (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-medium bg-zinc-100 text-zinc-600 border border-zinc-200">
              Can't check
            </span>
          );
        } else {
          statusBadge = (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-medium bg-zinc-100 text-zinc-600 border border-zinc-200">
              Manual
            </span>
          );
        }

        const actionName =
          entry.action === "maps"
            ? "MAPS"
            : entry.action === "book_next"
              ? `Booked ${(entry.check?.evidence as any)?.claimed ?? (entry.check?.evidence as any)?.found ?? entry.booked_count ?? ""}`
              : entry.action === "intake_form"
                ? "Intake Form"
                : "Goal";

        const isUndoDisabled = undoingEntryId === entry.id || Boolean(isFetchingActions);

        const reasonHumanText = (reason?: string) => {
          if (!reason) return null;
          switch (reason) {
            case "fewer_than_needed":
              return "Fewer appointments booked than needed to meet target";
            case "no_new_booking":
              return "No new bookings found for later days";
            case "new_booking":
            case "new_booking_found":
              return "Appointments booked covering target";
            case "awaiting_bookings_refresh":
              return "Awaiting ClubReady future bookings refresh";
            case "no_why":
              return "No personal why on file for client";
            case "generic_goal":
              return "Generic template goal given to 3+ clients";
            case "generic_goal_no_why":
              return "Template goal words and no personal why";
            case "goal_saved":
              return "Goal recorded with personal why";
            case "form_in_by_visit":
              return "Intake form received by visit day";
            case "awaiting_form":
              return "Awaiting form submission (normal prior to visit)";
            case "no_form_by_visit":
              return "No intake form received by end of visit day";
            case "form_after_visit":
              return "Form was submitted after the visit day ended";
            case "first_visit_not_found":
              return "First visit record was not found for intake verification";
            case "maps_reading":
              return "MAPS scan reading verified in session note";
            case "awaiting_nightly_run":
              return "Readings arrive next morning during nightly run";
            case "no_reading_in_note":
              return "Session note contains no MAPS reading";
            case "session_not_read":
              return "Session note was not read by nightly RPA sync";
            case "not_on_robot":
            case "location_not_on_robot":
              return "Studio is not enabled on nightly RPA sync";
            case "robot_run_skipped":
              return "Nightly RPA run was skipped for this studio";
            case "robot_run_failed":
              return "Nightly RPA run failed for this studio";
            case "no_robot_run":
              return "No nightly RPA run recorded for this date";
            case "no_day":
              return "Missing visit date for verification";
            case "no_client_id":
              return "Missing ClubReady client ID for verification";
            default:
              return reason.replace(/_/g, " ");
          }
        };

        const bkEvidence = entry.action === "book_next" ? (entry.check?.evidence as any) : null;
        const goalEvidence = entry.action === "goal" ? (entry.check?.evidence as any) : null;

        return (
          <TooltipProvider key={entry.id} delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-neutral-quaternary border border-neutral-tertiary">
                  <span className="font-bold text-dark-1">{actionName}</span>
                  {statusBadge}
                  <span className="text-[10px] text-grey-5 font-normal">
                    {staffName} {timeStr}
                  </span>
                  {isUndoable && onUndoAction && (
                    <button
                      type="button"
                      disabled={isUndoDisabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isUndoDisabled) return;
                        onUndoAction(entry);
                      }}
                      className={`ml-0.5 p-0.5 rounded transition-colors ${
                        isUndoDisabled
                          ? "text-zinc-300 opacity-40 cursor-not-allowed hover:text-zinc-300"
                          : "text-zinc-400 hover:text-rose-600 cursor-pointer"
                      }`}
                      title={
                        undoingEntryId === entry.id
                          ? "Withdrawing action log..."
                          : isFetchingActions
                            ? "Updating client actions..."
                            : "Undo this action log"
                      }
                    >
                      {undoingEntryId === entry.id ? (
                        <Loader2 className="w-3 h-3 animate-spin text-rose-500" />
                      ) : (
                        <Undo2 className="w-3 h-3" />
                      )}
                    </button>
                  )}
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs max-w-xs space-y-1.5 p-2.5">
                <p className="font-bold text-[11px]">
                  {actionName} logged by {staffName}
                </p>
                {entry.note && (
                  <p className="italic text-zinc-300">"{entry.note}"</p>
                )}
                {bkEvidence?.found != null && (
                  <div className="text-[10px] text-zinc-300 space-y-0.5">
                    <p>
                      {bkEvidence.claimed != null && `Claimed: ${bkEvidence.claimed} · `}
                      Found: {bkEvidence.found} appointment{bkEvidence.found === 1 ? "" : "s"}
                      {bkEvidence.needed != null && ` (needed ${bkEvidence.needed})`}
                      {bkEvidence.found_bookings != null && bkEvidence.found_bookings !== bkEvidence.found && (
                        <span className="text-zinc-400"> • {bkEvidence.found_bookings} bookings</span>
                      )}
                    </p>
                    {bkEvidence.found_by_client != null && bkEvidence.found_by_client > 0 && (
                      <p className="text-sky-300">
                        {bkEvidence.found_by_client} booked online by client (counts for desk)
                      </p>
                    )}
                    {Array.isArray(bkEvidence.bookings) &&
                      bkEvidence.bookings.some((b: any) => b?.still_booked === false) && (
                        <p className="text-amber-300">
                          Booked that day, later cancelled or moved in ClubReady (still counts for desk).
                        </p>
                      )}
                  </div>
                )}
                {goalEvidence?.why && (
                  <p className="text-[10px] text-zinc-300">
                    <span className="text-zinc-400">Why: </span>"{goalEvidence.why}"
                  </p>
                )}
                {goalEvidence?.template_clients != null && goalEvidence.template_clients >= 3 && (
                  <p className="text-[10px] text-amber-300">
                    Template phrasing used for {goalEvidence.template_clients} clients
                  </p>
                )}
                {entry.check?.reason && (
                  <p className="text-[10px] text-zinc-200">
                    {reasonHumanText(entry.check.reason)}
                  </p>
                )}
                {checkStatus === "pending" && (
                  <p className="text-[9px] text-zinc-400">
                    Normal on the day. System verifies overnight or at daytime run.
                  </p>
                )}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      })}
    </div>
  );
};

const SKIP_ACTION_LABELS: Record<SkipActionKind, string> = {
  maps: "MAPS",
  book_next: "Book Next",
  goal: "Goal",
};

const SkippedActionsList: React.FC<{
  skips?: SkipEntry[] | null;
  onUndoSkip?: (skip: SkipEntry) => void;
  undoingSkipId?: number | null;
  isFetchingActions?: boolean;
}> = ({ skips, onUndoSkip, undoingSkipId, isFetchingActions }) => {
  if (!skips || skips.length === 0) return null;

  return (
    <div className="mt-2 pt-2 border-t border-neutral-tertiary/60 flex flex-wrap items-center gap-1.5">
      <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 mr-1">
        Not Done:
      </span>
      {skips.map((skip) => {
        const staffName = skip.staff_name || skip.done_by_name || "Owner";
        const timeStr = formatUtcTime(skip.done_at);
        const actionLabel = SKIP_ACTION_LABELS[skip.action] || skip.action;
        const isUndoDisabled = undoingSkipId === skip.id || isFetchingActions;

        return (
          <TooltipProvider key={skip.id} delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-amber-50/90 text-amber-900 border border-amber-200 shadow-2xs">
                  <span className="font-bold">{actionLabel}</span>
                  <span>· {skip.reason_label}</span>
                  <span className="text-amber-700/80 text-[10px]">
                    ({staffName} {timeStr})
                  </span>
                  {onUndoSkip && (
                    <button
                      type="button"
                      disabled={isUndoDisabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        onUndoSkip(skip);
                      }}
                      className={`ml-0.5 p-0.5 rounded transition-colors ${
                        isUndoDisabled
                          ? "text-amber-300 opacity-40 cursor-not-allowed"
                          : "text-amber-600 hover:text-rose-600 cursor-pointer"
                      }`}
                      title={
                        undoingSkipId === skip.id
                          ? "Undoing..."
                          : "Undo not-completed reason"
                      }
                    >
                      {undoingSkipId === skip.id ? (
                        <Loader2 className="w-3 h-3 animate-spin text-rose-500" />
                      ) : (
                        <Undo2 className="w-3 h-3" />
                      )}
                    </button>
                  )}
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs max-w-xs space-y-1 p-2.5">
                <p className="font-bold text-[11px]">
                  {actionLabel} marked not done by {staffName}
                </p>
                <p className="text-[11px] text-zinc-200">
                  Reason: <strong>{skip.reason_label}</strong>
                </p>
                {skip.note && (
                  <p className="italic text-zinc-300">"{skip.note}"</p>
                )}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      })}
    </div>
  );
};

export const ClientArrivalCard: React.FC<ClientArrivalCardProps> = ({
  row,
  isCollapsed,
  onToggleCollapse,
  onGoalClick,
  onToggleFollowUp,
  onOpenNoteDrawer,
  onLogMaps,
  onLogBookNext,
  onUndoAction,
  skipReasons,
  onSkipAction,
  onUndoSkip,
  isLoggingAction,
  isSkippingAction,
  undoingEntryId,
  undoingSkipId,
  isFetchingActions,
  isToggling,
  copiedId,
  onCopyId,
  formatUtcDateTime,
}) => {
  const isStale = Boolean(row.stale);
  const hasFollowUpNote = Boolean(row.intake?.follow_up?.note);
  const isCompleted = isRowCompleted(row);
  const pendingActionsCount = getRowPendingActionsCount(row);
  const hasActions = pendingActionsCount > 0;
  const hasGoalBadge =
    row.badges.some((b) => b.startsWith("goal_")) ||
    (row.must_get?.some((m) => m.action === "goal" && !m.done && !m.skipped) ?? false);
  const pendingMustGet = row.must_get
    ? row.must_get.filter((item) => !item.done && !item.skipped)
    : [];

  // Collapsed accordion strip (compact view when tasks are completed or slot is in the past)
  if (isCollapsed) {
    return (
      <div
        onClick={onToggleCollapse}
        className={`group relative bg-white hover:bg-neutral-quaternary/50 rounded-xl px-3.5 py-2.5 border transition-all duration-200 cursor-pointer flex items-center justify-between gap-3 shadow-2xs hover:border-primary-base/40 ${
          isCompleted
            ? "border-emerald-200/90 bg-emerald-50/25"
            : "border-neutral-tertiary"
        }`}
      >
        {/* Left: Avatar, Client Name, Arrival time, First visit tag, Assigned flexologist */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-[10px] border shrink-0 ${
              row.first_visit
                ? "bg-primary-base text-white border-primary-base"
                : "bg-primary-base/10 text-primary-base border-primary-base/20"
            }`}
          >
            {getInitials(row.client_name)}
          </div>

          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="font-extrabold text-dark-1 text-xs sm:text-sm truncate">
              {row.client_name || "Unknown Client"}
            </span>

            {(row.booking_start || row.booking_end) && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-grey-5 shrink-0">
                <Clock className="w-3 h-3 text-grey-4" />
                <span>{row.booking_start}</span>
              </span>
            )}

            {row.first_visit && (
              <span className="px-1.5 py-0.2 rounded-md text-[9px] font-black bg-amber-100 text-amber-950 border border-amber-200 shrink-0">
                1st Visit
              </span>
            )}

            {row.handoff_brief_status === "ready" &&
              row.handoff_brief &&
              !row.handoff_brief.empty && (
                <>
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold bg-primary-base/10 text-primary-base border border-primary-base/20 shrink-0"
                    title="Click row to view full Flexologist Handoff Brief"
                  >
                    <ClipboardList className="w-2.5 h-2.5" />
                    Brief Ready
                  </span>
                  {row.handoff_brief.restrictions && (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200 shrink-0 max-w-[180px] truncate"
                      title={`Restrictions: ${row.handoff_brief.restrictions}`}
                    >
                      <ShieldAlert className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">Restrictions</span>
                    </span>
                  )}
                </>
              )}

            {row.booking_with && (
              <span className="text-[11px] text-grey-4 hidden md:inline truncate">
                · with {row.booking_with}
              </span>
            )}
          </div>
        </div>

        {/* Right: Status badge & Expand chevron */}
        <div className="flex items-center gap-2 shrink-0">
          {isCompleted ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
              <Check className="w-3 h-3 text-emerald-600" />
              <span>All Tasks Done</span>
              {row.actions_taken && row.actions_taken.length > 0 && (
                <span className="text-emerald-800/80 font-bold ml-0.5">
                  ({row.actions_taken.length} logged)
                </span>
              )}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
              <span>{pendingActionsCount} pending</span>
            </span>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse?.();
            }}
            className="p-1 rounded-lg text-grey-4 hover:text-dark-1 hover:bg-neutral-tertiary/60 transition-colors cursor-pointer"
            title="Expand client details & actions"
            aria-label="Expand client details"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`group relative bg-white rounded-2xl p-4 border transition-all duration-200 hover:shadow-md hover:border-primary-base/40 ${hasActions
        ? "border-neutral-tertiary"
        : "border-neutral-tertiary/70 bg-neutral-quaternary/10"
        }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left Section: Avatar, Client Name, CR ID, Session & Staff*/}
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="relative shrink-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-xs border ${row.first_visit
                ? "bg-primary-base text-white border-primary-base shadow-xs"
                : "bg-primary-base/10 text-primary-base border-primary-base/20"
                }`}
            >
              {getInitials(row.client_name)}
            </div>
            {row.first_visit && (
              <span
                title="First Time Client"
                className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-full text-[9px] font-black bg-amber-400 text-amber-950 border border-white shadow-2xs"
              >
                1st
              </span>
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-black text-dark-1 text-sm sm:text-base leading-tight truncate">
                {row.client_name || "Unknown Client"}
              </span>

              {/* Arrival time pill (e.g. 1:30 PM - 1:55 PM) */}
              {(row.booking_start || row.booking_end) && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-neutral-quaternary text-dark-1 border border-neutral-tertiary text-[11px] font-black shadow-2xs">
                  <Clock className="w-3 h-3 text-primary-base" />
                  <span>{row.booking_start || "Open"}</span>
                  {row.booking_end && (
                    <span className="text-grey-5 font-bold">
                      - {row.booking_end}
                    </span>
                  )}
                </span>
              )}

              {row.first_visit && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-primary-base/10 text-primary-base border border-primary-base/20">
                  First Visit
                </span>
              )}

              {isStale && row.last_seen_at && (
                <TooltipProvider delayDuration={150}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex items-center gap-0.5 text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded text-[10px] font-bold cursor-help border border-amber-200">
                        <AlertTriangle className="w-3 h-3" />
                        <span>as of {formatUtcDateTime(row.last_seen_at)}</span>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs text-xs">
                      <p>
                        This booking was not seen in the latest run. It may have
                        been rescheduled or cancelled in ClubReady.
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs text-grey-5 flex-wrap">
              {row.clubready_user_id ? (
                <button
                  type="button"
                  onClick={(e) => onCopyId(row.clubready_user_id!, e)}
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-grey-2 hover:text-dark-1 cursor-pointer transition-colors"
                  title="Copy ClubReady User ID"
                >
                  <span>CR: {row.clubready_user_id}</span>
                  {copiedId === row.clubready_user_id ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3 text-grey-2" />
                  )}
                </button>
              ) : (
                <span className="text-[11px] text-grey-2">No CR ID</span>
              )}

              <span className="w-1 h-1 rounded-full bg-neutral-tertiary hidden sm:inline-block" />

              <span className="font-semibold text-dark-1 text-[11px] inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-grey-2 shrink-0" />
                <span>{row.booking_detail || "Stretch Session"}</span>
                {row.session_mins && (
                  <span className="text-grey-2 font-mono">
                    ({row.session_mins}m)
                  </span>
                )}
              </span>

              {row.booking_with && (
                <>
                  <span className="w-1 h-1 rounded-full bg-neutral-tertiary hidden sm:inline-block" />
                  <span className="text-[11px] inline-flex items-center gap-1 text-grey-5">
                    <User className="w-3 h-3 text-grey-2 shrink-0" />
                    <span>with</span>
                    <strong className="text-dark-1 font-bold">
                      {row.booking_with}
                    </strong>
                  </span>
                </>
              )}

              {row.location_name && (
                <>
                  <span className="w-1 h-1 rounded-full bg-neutral-tertiary hidden md:inline-block" />
                  <span className="text-[11px] text-grey-5 inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-grey-2 shrink-0" />
                    <span>{row.location_name}</span>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Section: Badges & Fast Action Buttons */}
        <div className="flex items-center justify-between sm:justify-end gap-3 flex-wrap pt-2 lg:pt-0 border-t lg:border-t-0 border-neutral-tertiary/60">
          {/* Action Badges / Must Get Line */}
          <div className="flex flex-wrap items-center gap-1">
            {row.must_get ? (
              pendingMustGet.length === 0 ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>✓ No Action Needed</span>
                </span>
              ) : (
                <>
                  <span className="text-[11px] font-black uppercase tracking-wider text-grey-5 mr-0.5 shrink-0">
                    Must Get:
                  </span>
                  {pendingMustGet.map((item) => (
                    <MustGetChip
                      key={item.action}
                      item={item}
                      row={row}
                      skipReasons={skipReasons}
                      onGoalClick={onGoalClick}
                      onToggleFollowUp={onToggleFollowUp}
                      onLogMaps={onLogMaps}
                      onLogBookNext={onLogBookNext}
                      onUndoAction={onUndoAction}
                      onSkipAction={onSkipAction}
                      isToggling={isToggling}
                      isLoggingAction={isLoggingAction}
                      isSkippingAction={isSkippingAction}
                      undoingEntryId={undoingEntryId}
                    />
                  ))}
                </>
              )
            ) : row.badges.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>✓ No Action Needed</span>
              </span>
            ) : (
              <>
                <span className="text-[11px] font-black uppercase tracking-wider text-grey-5 mr-0.5 shrink-0">
                  Must Get:
                </span>
                {row.badges.map((badgeKey) => (
                  <ActionBadgeChip
                    key={badgeKey}
                    badgeKey={badgeKey}
                    row={row}
                    onGoalClick={onGoalClick}
                    onToggleFollowUp={onToggleFollowUp}
                    onLogMaps={onLogMaps}
                    onLogBookNext={onLogBookNext}
                    isToggling={isToggling}
                    isLoggingAction={isLoggingAction}
                  />
                ))}
              </>
            )}
          </div>

          {/* Quick Action Buttons Group */}
          {((!hasGoalBadge && row.clubready_user_id) || (row.intake && !row.intake.form_received && row.clubready_user_id)) && (
            <div className="flex items-center gap-1.5 shrink-0 pl-1 border-l border-neutral-tertiary/70">
              {!hasGoalBadge && row.clubready_user_id && (
                <TooltipProvider delayDuration={150}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => onGoalClick(row)}
                        className="p-2 rounded-xl border border-primary-base/20 bg-primary-base/5 hover:bg-primary-base hover:text-white text-primary-base font-extrabold transition-all cursor-pointer shadow-2xs group"
                        aria-label="View Record & Goals"
                      >
                        <Eye className="w-4 h-4 transition-transform group-hover:scale-110" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="text-xs">
                      <p className="font-semibold text-[11px]">
                        View Record & Goals
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}

              {row.intake && !row.intake.form_received && row.clubready_user_id && (
                <TooltipProvider delayDuration={150}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => onOpenNoteDrawer(row)}
                        className={`p-2 rounded-xl border transition-all cursor-pointer ${hasFollowUpNote
                          ? "bg-blue-50 text-blue-600 border-blue-300 hover:bg-blue-100 shadow-2xs"
                          : "bg-white text-zinc-400 border-zinc-200 hover:border-zinc-400 hover:text-zinc-600"
                          }`}
                        aria-label={
                          hasFollowUpNote
                            ? `Note: "${row.intake?.follow_up?.note}"`
                            : "Add follow-up note"
                        }
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="text-xs max-w-xs">
                      <p className="font-semibold text-[11px]">
                        {hasFollowUpNote
                          ? `Note: "${row.intake?.follow_up?.note}" (Click to edit)`
                          : "Add Follow-up Note"}
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
          )}

          {/* Collapse Card Toggle Button */}
          {onToggleCollapse && (
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={onToggleCollapse}
                    className="p-2 rounded-xl border border-neutral-tertiary/70 bg-neutral-quaternary/40 hover:bg-neutral-quaternary hover:text-dark-1 text-grey-5 transition-all cursor-pointer shadow-2xs"
                    aria-label="Collapse client card"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">
                  <p className="font-semibold text-[11px]">Collapse Card</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      </div>

      {/* Flexologist Handoff Brief (from Intake Form) */}
      <HandoffBriefSection
        key={`${row.booking_id ?? row.clubready_user_id ?? row.client_name}:${row.booking_date}:${row.handoff_brief?.submission_id ?? ""}`}
        brief={row.handoff_brief}
        status={row.handoff_brief_status}
        isFirstVisit={row.first_visit}
      />

      {/* Goal & Why Preview */}
      {(row.goal?.goal || row.goal?.why) && (
        <div className="mt-3 pt-2.5 border-t border-neutral-tertiary/60 text-xs space-y-1">
          {row.goal.goal && (
            <div className="flex items-start gap-1.5 text-zinc-700">
              <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
              <span className="font-black text-dark-1 text-[11px]">Goal:</span>
              <span className="italic text-[11px] text-zinc-800 font-semibold">
                "{row.goal.goal}"
              </span>
              {row.goal.days_since !== null && (
                <span className="text-[10px] text-zinc-400 font-normal shrink-0">
                  ({row.goal.days_since}d ago)
                </span>
              )}
            </div>
          )}
          {row.goal.why && (
            <div className="flex items-start gap-1.5 pl-5 text-[11px] leading-snug">
              <span className="font-bold text-purple-900 shrink-0">Why:</span>
              <div className="min-w-0 flex-1">
                <span className="italic text-zinc-700 font-medium">
                  "{row.goal.why}"
                </span>
                {row.goal.why_source && (
                  <span className="text-[10px] text-zinc-400 font-normal ml-1 inline-block">
                    · from {formatGoalSource(row.goal.why_source)}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Actions Taken Audit & Verification Bar */}
      <ActionsTakenList
        actions={row.actions_taken}
        onUndoAction={onUndoAction}
        undoingEntryId={undoingEntryId}
        isFetchingActions={isFetchingActions}
      />
      <SkippedActionsList
        skips={row.skips}
        onUndoSkip={onUndoSkip}
        undoingSkipId={undoingSkipId}
        isFetchingActions={isFetchingActions}
      />
    </div>
  );
};

export const ClientActionGridCard: React.FC<ClientArrivalCardProps> = ({
  row,
  onGoalClick,
  onToggleFollowUp,
  onOpenNoteDrawer,
  onLogMaps,
  onLogBookNext,
  onUndoAction,
  skipReasons,
  onSkipAction,
  onUndoSkip,
  isLoggingAction,
  isSkippingAction,
  undoingEntryId,
  undoingSkipId,
  isFetchingActions,
  isToggling,
  copiedId,
  onCopyId,
  formatUtcDateTime,
}) => {
  const isStale = Boolean(row.stale);
  const hasFollowUpNote = Boolean(row.intake?.follow_up?.note);
  const isCompleted = isRowCompleted(row);
  const pendingActionsCount = getRowPendingActionsCount(row);
  const hasActions = pendingActionsCount > 0;
  const hasGoalBadge =
    row.badges.some((b) => b.startsWith("goal_")) ||
    (row.must_get?.some((m) => m.action === "goal" && !m.done && !m.skipped) ?? false);
  const gridPendingMustGet = row.must_get
    ? row.must_get.filter((item) => !item.done && !item.skipped)
    : [];

  return (
    <div
      className={`group relative bg-white rounded-3xl p-5 border transition-all duration-200 hover:shadow-lg flex flex-col justify-between space-y-4 ${
        isCompleted
          ? "border-emerald-200/90 bg-emerald-50/15 hover:border-emerald-300"
          : hasActions
            ? "border-neutral-tertiary hover:border-primary-base/50"
            : "border-neutral-tertiary/70 bg-neutral-quaternary/10 hover:border-neutral-tertiary"
      }`}
    >
      {/* Top Header: Time Pill & Status Badges */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-neutral-quaternary text-dark-1 border border-neutral-tertiary text-xs font-black shadow-2xs">
          <Clock className="w-3.5 h-3.5 text-primary-base" />
          <span>{row.booking_start || "Open Visit"}</span>
          {row.booking_end && (
            <span className="text-grey-5 font-bold">
              - {row.booking_end}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {row.first_visit && (
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-primary-base/10 text-primary-base border border-primary-base/20">
              1st Visit
            </span>
          )}
          {row.location_name && (
            <span className="text-[11px] text-grey-5 font-semibold inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 text-grey-2 shrink-0" />
              <span className="truncate max-w-[120px]">
                {row.location_name}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Middle: Client Profile */}
      <div className="flex items-start gap-3.5 pt-1">
        <div className="relative shrink-0">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-sm border ${row.first_visit
              ? "bg-primary-base text-white border-primary-base shadow-xs"
              : "bg-primary-base/10 text-primary-base border-primary-base/20"
              }`}
          >
            {getInitials(row.client_name)}
          </div>
          {row.first_visit && (
            <span
              title="First Time Client"
              className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-full text-[9px] font-black bg-amber-400 text-amber-950 border border-white shadow-2xs"
            >
              1st
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <h4 className="font-black text-dark-1 text-base leading-snug truncate">
            {row.client_name || "Unknown Client"}
          </h4>

          <div className="flex items-center gap-2 text-xs text-grey-5 flex-wrap">
            {row.clubready_user_id ? (
              <button
                type="button"
                onClick={(e) => onCopyId(row.clubready_user_id!, e)}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-grey-2 hover:text-dark-1 cursor-pointer transition-colors"
                title="Copy ClubReady User ID"
              >
                <span>CR: {row.clubready_user_id}</span>
                {copiedId === row.clubready_user_id ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3 text-grey-2" />
                )}
              </button>
            ) : (
              <span className="text-[11px] text-grey-2">No CR ID</span>
            )}

            {isStale && row.last_seen_at && (
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex items-center gap-0.5 text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded text-[10px] font-bold cursor-help border border-amber-200">
                      <AlertTriangle className="w-3 h-3" />
                      <span>{formatUtcDateTime(row.last_seen_at)}</span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-xs text-xs">
                    <p>
                      This booking was not seen in the latest run. It may have
                      been rescheduled or cancelled in ClubReady.
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>

          <div className="text-xs text-grey-5 pt-0.5 space-y-0.5">
            <p className="font-bold text-dark-1 text-xs">
              {row.booking_detail || "Stretch Session"}
              {row.session_mins && (
                <span className="text-grey-2 font-normal ml-1">
                  ({row.session_mins}m)
                </span>
              )}
            </p>
            {row.booking_with && (
              <p className="text-[11px] text-grey-5 flex items-center gap-1">
                <User className="w-3 h-3 text-grey-2 shrink-0" />
                <span>with</span>
                <span className="font-bold text-dark-1">
                  {row.booking_with}
                </span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Flexologist Handoff Brief (from Intake Form) */}
      <HandoffBriefSection
        key={`${row.booking_id ?? row.clubready_user_id ?? row.client_name}:${row.booking_date}:${row.handoff_brief?.submission_id ?? ""}`}
        brief={row.handoff_brief}
        status={row.handoff_brief_status}
        isFirstVisit={row.first_visit}
        compact
      />

      {/* Goal & Why Preview */}
      {(row.goal?.goal || row.goal?.why) && (
        <div className="pt-2.5 pb-0.5 border-t border-neutral-tertiary/60 text-xs space-y-1.5">
          {row.goal.goal && (
            <div className="flex items-start gap-1.5 text-zinc-700">
              <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 leading-snug">
                <span className="font-black text-dark-1 text-[11px] mr-1">Goal:</span>
                <span className="italic text-[11px] text-zinc-800 font-semibold">
                  "{row.goal.goal}"
                </span>
                {row.goal.days_since !== null && (
                  <span className="text-[10px] text-zinc-400 font-normal ml-1 shrink-0">
                    ({row.goal.days_since}d ago)
                  </span>
                )}
              </div>
            </div>
          )}
          {row.goal.why && (
            <div className="flex items-start gap-1.5 pl-5 text-[11px] leading-snug">
              <span className="font-bold text-purple-900 shrink-0">Why:</span>
              <div className="min-w-0 flex-1">
                <span className="italic text-zinc-700 font-medium">
                  "{row.goal.why}"
                </span>
                {row.goal.why_source && (
                  <span className="text-[10px] text-zinc-400 font-normal ml-1 inline-block">
                    · from {formatGoalSource(row.goal.why_source)}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Critical Action Badges / Must Get */}
      <div className="pt-2 border-t border-neutral-tertiary/60 min-h-[44px] flex items-center">
        <div className="flex flex-wrap items-center gap-1.5 w-full">
          {row.must_get ? (
            gridPendingMustGet.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>✓ No Action Needed</span>
              </span>
            ) : (
              <>
                <span className="text-[11px] font-black uppercase tracking-wider text-grey-5 mr-0.5 shrink-0">
                  Must Get:
                </span>
                {gridPendingMustGet.map((item) => (
                  <MustGetChip
                    key={item.action}
                    item={item}
                    row={row}
                    skipReasons={skipReasons}
                    onGoalClick={onGoalClick}
                    onToggleFollowUp={onToggleFollowUp}
                    onLogMaps={onLogMaps}
                    onLogBookNext={onLogBookNext}
                    onUndoAction={onUndoAction}
                    onSkipAction={onSkipAction}
                    isToggling={isToggling}
                    isLoggingAction={isLoggingAction}
                    isSkippingAction={isSkippingAction}
                    undoingEntryId={undoingEntryId}
                  />
                ))}
              </>
            )
          ) : row.badges.length === 0 ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              <span>✓ No Action Needed</span>
            </span>
          ) : (
            <>
              <span className="text-[11px] font-black uppercase tracking-wider text-grey-5 mr-0.5 shrink-0">
                Must Get:
              </span>
              {row.badges.map((badgeKey) => (
                <ActionBadgeChip
                  key={badgeKey}
                  badgeKey={badgeKey}
                  row={row}
                  onGoalClick={onGoalClick}
                  onToggleFollowUp={onToggleFollowUp}
                  onLogMaps={onLogMaps}
                  onLogBookNext={onLogBookNext}
                  isToggling={isToggling}
                  isLoggingAction={isLoggingAction}
                />
              ))}
            </>
          )}
        </div>
      </div>

      {/* Actions Taken Audit & Verification Bar */}
      <ActionsTakenList
        actions={row.actions_taken}
        onUndoAction={onUndoAction}
        undoingEntryId={undoingEntryId}
        isFetchingActions={isFetchingActions}
      />
      <SkippedActionsList
        skips={row.skips}
        onUndoSkip={onUndoSkip}
        undoingSkipId={undoingSkipId}
        isFetchingActions={isFetchingActions}
      />

      {/* Footer: Quick Action Buttons */}
      {((!hasGoalBadge && row.clubready_user_id) || (row.intake && !row.intake.form_received && row.clubready_user_id)) && (
        <div className="pt-3 border-t border-neutral-tertiary/60 flex items-center justify-end gap-1.5">
          {!hasGoalBadge && row.clubready_user_id && (
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onGoalClick(row)}
                    className="p-2 rounded-xl border border-primary-base/20 bg-primary-base/5 hover:bg-primary-base hover:text-white text-primary-base font-extrabold transition-all cursor-pointer shadow-2xs group"
                    aria-label="View Record & Goals"
                  >
                    <Eye className="w-4 h-4 transition-transform group-hover:scale-110" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">
                  <p className="font-semibold text-[11px]">
                    View Record & Goals
                  </p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          {row.intake && !row.intake.form_received && row.clubready_user_id && (
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onOpenNoteDrawer(row)}
                    className={`p-2 rounded-xl border transition-all cursor-pointer ${hasFollowUpNote
                      ? "bg-blue-50 text-blue-600 border-blue-300 hover:bg-blue-100 shadow-2xs"
                      : "bg-white text-zinc-400 border-zinc-200 hover:border-zinc-400 hover:text-zinc-600"
                      }`}
                    aria-label={
                      hasFollowUpNote
                        ? `Note: "${row.intake?.follow_up?.note}"`
                        : "Add follow-up note"
                    }
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs max-w-xs">
                  <p className="font-semibold text-[11px]">
                    {hasFollowUpNote
                      ? `Note: "${row.intake?.follow_up?.note}" (Click to edit)`
                      : "Add Follow-up Note"}
                  </p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      )}
    </div>
  );
};

