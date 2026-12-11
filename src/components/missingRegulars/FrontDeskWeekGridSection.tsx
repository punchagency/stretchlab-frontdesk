import React, { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertTriangle,
  BellOff,
  CalendarCheck2,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Info,
  Phone,
  RotateCcw,
  Send,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { DataTable, FilterDropdown, Spinner } from "../shared";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import type { DeskStaffMember } from "../../service/clientActions";
import {
  useCreateFrontDeskWeekGridAction,
  useFrontDeskFlexologists,
  useFrontDeskWeekGrid,
  useUndoFrontDeskWeekGridAction,
} from "../../hooks/useWeekGrid";
import type {
  MissingRegular,
  StudioFlexologist,
} from "../../types/weekGrid";
import { renderSuccessToast } from "../../utils/toast";
import { useFeatures } from "../../hooks/useFeatures";
import {
  FrontDeskOutreachActionModal,
  type FrontDeskActionMode,
} from "./FrontDeskOutreachActionModal";

interface FrontDeskWeekGridSectionProps {
  staffList: DeskStaffMember[];
  defaultStaffId: number | null;
}

interface MissingRowWithId extends MissingRegular {
  id: string;
}

type MissingFilterTab = "all" | "slot" | "flexible";

const addDaysIso = (isoDate: string, days: number): string => {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

const formatShortDate = (isoDate: string | null | undefined): string => {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const formatWeekRange = (startIso: string, endIso: string): string => {
  const parse = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  const s = parse(startIso);
  const e = parse(endIso);
  const sLabel = s.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const eLabel = e.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return `${sLabel} - ${eLabel}`;
};



const GridLoadingSkeleton: React.FC = () => (
  <div className="space-y-5 animate-pulse">
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="bg-white p-5 rounded-2xl border border-neutral-tertiary flex items-center gap-4"
        >
          <div className="w-12 h-12 rounded-xl bg-neutral-quaternary shrink-0" />
          <div className="space-y-2 flex-1">
            <div className="h-3 w-24 rounded bg-neutral-quaternary" />
            <div className="h-6 w-14 rounded bg-neutral-quaternary" />
          </div>
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 md:grid-cols-4 xl:grid-cols-7 gap-3">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <div
          key={i}
          className="rounded-2xl border border-neutral-tertiary bg-white overflow-hidden min-h-[240px]"
        >
          <div className="h-14 bg-neutral-quaternary/50 border-b border-neutral-tertiary" />
          <div className="p-3 space-y-2">
            <div className="h-12 rounded-xl bg-neutral-quaternary/50" />
            <div className="h-12 rounded-xl bg-neutral-quaternary/50" />
            <div className="h-10 rounded-xl bg-neutral-quaternary/30 border border-dashed border-neutral-tertiary" />
          </div>
        </div>
      ))}
    </div>
    <div className="bg-white p-6 rounded-3xl border border-neutral-tertiary space-y-3">
      <div className="h-5 w-52 rounded bg-neutral-quaternary" />
      <div className="h-10 w-full rounded-xl bg-neutral-quaternary/50" />
      <div className="h-10 w-full rounded-xl bg-neutral-quaternary/50" />
      <div className="h-10 w-full rounded-xl bg-neutral-quaternary/50" />
    </div>
  </div>
);

export const FrontDeskWeekGridSection: React.FC<
  FrontDeskWeekGridSectionProps
> = ({ staffList, defaultStaffId }) => {
  const [selectedLocation, setSelectedLocation] = useState<string>("");
  const [selectedFlexName, setSelectedFlexName] = useState<string>("");
  const [weekStart, setWeekStart] = useState<string | undefined>(undefined);
  const [showMissing, setShowMissing] = useState<boolean>(true);
  const [showCancellations, setShowCancellations] = useState<boolean>(true);
  const [missingFilterTab, setMissingFilterTab] =
    useState<MissingFilterTab>("all");
  const [tablePage, setTablePage] = useState<number>(1);
  const tablePageSize = 15;
  const [mobileDayIdx, setMobileDayIdx] = useState<number>(0);
  const [showSnoozedList, setShowSnoozedList] = useState<boolean>(false);
  const [showBookedElsewhereList, setShowBookedElsewhereList] =
    useState<boolean>(false);

  const [actionModal, setActionModal] = useState<{
    regular: MissingRegular;
    mode: FrontDeskActionMode;
  } | null>(null);
  const [undoingActionId, setUndoingActionId] = useState<number | null>(null);

  const {
    data: flexRes,
    isLoading: flexLoading,
    error: flexError,
    refetch: refetchFlexologists,
  } = useFrontDeskFlexologists();

  const coveredLocations = flexRes?.data?.locations || [];
  const allFlexologists = flexRes?.data?.flexologists || [];

  // Filter flexologists to selected covered location (client-side via normalized name or store_id)
  const visibleFlexologists = useMemo(() => {
    let list = allFlexologists;
    if (selectedLocation) {
      const locRow = coveredLocations.find(
        (l) =>
          (l.normalized_location_name || l.location_name) === selectedLocation ||
          l.location_name === selectedLocation
      );
      const targetNorm = (
        locRow?.normalized_location_name || selectedLocation
      ).toLowerCase();
      const targetId = locRow?.location_id || "";
      list = allFlexologists.filter((f) => {
        const matchName = f.locations.some(
          (loc) => loc.toLowerCase() === targetNorm
        );
        const matchId = targetId ? f.store_ids.includes(targetId) : false;
        return matchName || matchId;
      });
    }
    return [...list].sort((a, b) => {
      if (a.has_upcoming !== b.has_upcoming) return a.has_upcoming ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [allFlexologists, coveredLocations, selectedLocation]);

  // Keep selectedFlexName synced with available flexologists
  useEffect(() => {
    if (visibleFlexologists.length === 0) {
      if (selectedFlexName) setSelectedFlexName("");
      return;
    }
    const stillValid = visibleFlexologists.some(
      (f) => f.name === selectedFlexName
    );
    if (!stillValid) {
      setSelectedFlexName(visibleFlexologists[0].name);
    }
  }, [visibleFlexologists, selectedFlexName]);

  const activeFlexologist: StudioFlexologist | null = useMemo(
    () =>
      visibleFlexologists.find((f) => f.name === selectedFlexName) || null,
    [visibleFlexologists, selectedFlexName]
  );

  const { has: hasFeature } = useFeatures();
  const hasMissingRegulars = hasFeature("missing_regulars");

  const {
    data: gridData,
    isLoading: gridLoading,
    isFetching: gridFetching,
    error: gridError,
    refetch: refetchGrid,
  } = useFrontDeskWeekGrid(
    selectedFlexName || null,
    weekStart,
    selectedLocation || undefined
  );

  const missingEnabled =
    hasMissingRegulars && gridData?.missing_regulars_enabled !== false;

  // Sync mobile day selector to today when a new week loads
  useEffect(() => {
    if (!gridData?.days?.length) return;
    const todayIdx = gridData.days.findIndex((d) => d.is_today);
    setMobileDayIdx(todayIdx >= 0 ? todayIdx : 0);
  }, [gridData?.week_start]);

  const createActionMutation = useCreateFrontDeskWeekGridAction();
  const undoActionMutation = useUndoFrontDeskWeekGridAction();

  // Merge grid-pinned ghost cards + missing_this_week into unified Missing Regulars table
  const allMissingRows: MissingRowWithId[] = useMemo(() => {
    if (!gridData) return [];
    const seen = new Set<string>();
    const combined: MissingRowWithId[] = [];

    const pushItem = (m: MissingRegular) => {
      const key = `${m.client_id || m.client_name.toLowerCase()}-${m.suggested_date || "flex"}-${m.usual_time || ""}`;
      if (seen.has(key)) return;
      seen.add(key);
      combined.push({ ...m, id: key });
    };

    for (const day of gridData.days || []) {
      for (const m of day.missing_slot_suggestions || []) {
        pushItem(m);
      }
    }
    for (const m of gridData.missing_this_week || []) {
      pushItem(m);
    }

    const urgencyRank = { high: 0, medium: 1, low: 2 } as const;
    return combined.sort((a, b) => {
      const aActed = a.outreach ? 1 : 0;
      const bActed = b.outreach ? 1 : 0;
      if (aActed !== bActed) return aActed - bActed;
      if (urgencyRank[a.urgency] !== urgencyRank[b.urgency]) {
        return urgencyRank[a.urgency] - urgencyRank[b.urgency];
      }
      return b.days_since_last_visit - a.days_since_last_visit;
    });
  }, [gridData]);

  const filteredMissingRows = useMemo(() => {
    if (missingFilterTab === "slot") {
      return allMissingRows.filter((m) => m.placement === "slot");
    }
    if (missingFilterTab === "flexible") {
      return allMissingRows.filter((m) => m.placement !== "slot");
    }
    return allMissingRows;
  }, [allMissingRows, missingFilterTab]);

  // Reset table pagination when filter, flexologist, location, or week changes
  useEffect(() => {
    setTablePage(1);
  }, [missingFilterTab, selectedFlexName, selectedLocation, weekStart]);

  const totalTablePages = Math.max(
    1,
    Math.ceil(filteredMissingRows.length / tablePageSize)
  );
  const validTablePage = Math.min(Math.max(1, tablePage), totalTablePages);
  const paginatedMissingRows = useMemo(() => {
    const start = (validTablePage - 1) * tablePageSize;
    return filteredMissingRows.slice(start, start + tablePageSize);
  }, [filteredMissingRows, validTablePage, tablePageSize]);

  const handleCopyPhone = (phone: string, clientName: string) => {
    navigator.clipboard?.writeText(phone).then(() => {
      renderSuccessToast(`Copied ${clientName}'s phone number.`);
    });
  };

  const handleUndoAction = async (
    actionId: number,
    staffId?: number | null
  ) => {
    setUndoingActionId(actionId);
    try {
      await undoActionMutation.mutateAsync({
        actionId,
        staffId: staffId ?? defaultStaffId ?? null,
      });
    } finally {
      setUndoingActionId(null);
    }
  };

  const missingColumns = useMemo<ColumnDef<MissingRowWithId>[]>(
    () => [
      {
        accessorKey: "client_name",
        header: "Client",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5 min-w-[160px]">
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${item.urgency === "high"
                    ? "bg-amber-500"
                    : item.urgency === "medium"
                      ? "bg-primary-base"
                      : "bg-slate-400"
                    }`}
                />
                <span className="font-extrabold text-dark-1 text-xs sm:text-sm">
                  {item.client_name}
                </span>
              </div>
              {item.phone && (
                <button
                  type="button"
                  onClick={() => handleCopyPhone(item.phone!, item.client_name)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-base hover:underline cursor-pointer"
                >
                  <Phone className="w-3 h-3" />
                  <span>{item.phone}</span>
                  <Copy className="w-2.5 h-2.5 opacity-70" />
                </button>
              )}
              {item.membership_type && (
                <p className="text-[11px] text-grey-5 truncate max-w-[200px]">
                  {item.membership_type}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "usual_slot",
        header: "Usual Slot / History",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-dark-1">
                {item.usual_weekday && item.usual_time
                  ? `${item.usual_weekday} · ${item.usual_time}`
                  : item.cadence_label || "Flexible schedule"}
              </p>
              <p className="text-[11px] text-grey-5">
                Last visit {item.days_since_last_visit}d ago ({item.visits_90d}{" "}
                in 90d)
              </p>
              {item.placement === "slot_taken" && item.slot_conflict && (
                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  Usual slot taken
                </span>
              )}
              {item.placement === "outside_shift" && (
                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-50 text-violet-700 border border-violet-200">
                  Outside working hours
                </span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "reasons",
        header: "Signals",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex flex-wrap gap-1 max-w-xs">
              {item.reasons.length > 0 ? (
                item.reasons.slice(0, 3).map((r, idx) => (
                  <span
                    key={idx}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${r.toLowerCase().includes("cancel")
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : r.toLowerCase().includes("credit")
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : "bg-neutral-quaternary/60 text-dark-1 border-neutral-tertiary"
                      }`}
                  >
                    {r}
                  </span>
                ))
              ) : (
                <span className="text-xs text-grey-5">-</span>
              )}
            </div>
          );
        },
      },
      {
        id: "outreach_status",
        header: "Status",
        cell: ({ row }) => {
          const outreach = row.original.outreach;
          if (!outreach) {
            return (
              <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-neutral-quaternary text-grey-5 border border-neutral-tertiary">
                Not contacted
              </span>
            );
          }
          if (outreach.action_type === "reached_out") {
            return (
              <div className="space-y-0.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3 h-3" />
                  Reached out
                  {outreach.desk_staff_name
                    ? ` (${outreach.desk_staff_name})`
                    : ""}
                </span>
                {outreach.note && (
                  <p className="text-[11px] text-grey-5 max-w-[200px] truncate">
                    {outreach.note}
                  </p>
                )}
              </div>
            );
          }
          return (
            <div className="space-y-0.5">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${outreach.desk_status === "done"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : outreach.desk_status === "dismissed"
                    ? "bg-neutral-quaternary text-grey-5 border-neutral-tertiary"
                    : "bg-indigo-50 text-indigo-700 border-indigo-200"
                  }`}
              >
                <Send className="w-3 h-3" />
                {outreach.desk_status === "done"
                  ? `Desk done${outreach.desk_staff_name ? ` (${outreach.desk_staff_name})` : ""}`
                  : outreach.desk_status === "dismissed"
                    ? "Desk dismissed"
                    : "In Handoff Queue"}
              </span>
              {outreach.desk_note && (
                <p className="text-[11px] text-grey-5 max-w-[200px] truncate">
                  {outreach.desk_note}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "Front Desk Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const outreach = item.outreach;
          const isUndoing =
            outreach != null && undoingActionId === outreach.id;

          if (outreach) {
            return (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setActionModal({ regular: item, mode: "reached_out" })
                  }
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold bg-neutral-quaternary hover:bg-neutral-quaternary/80 text-dark-1 border border-neutral-tertiary transition-colors cursor-pointer"
                >
                  Update
                </button>
                <button
                  type="button"
                  disabled={isUndoing}
                  onClick={() => handleUndoAction(outreach.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold text-grey-5 hover:text-rose-700 hover:bg-rose-50 border border-neutral-tertiary transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isUndoing ? (
                    <Spinner className="w-3 h-3" />
                  ) : (
                    <RotateCcw className="w-3 h-3" />
                  )}
                  Undo
                </button>
              </div>
            );
          }

          return (
            <div className="flex items-center gap-1.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() =>
                      setActionModal({ regular: item, mode: "reached_out" })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-extrabold bg-primary-base hover:bg-primary-base/90 text-white shadow-2xs cursor-pointer transition-all"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Reached Out
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  Log a call, text, or in-studio reach-out so the team avoids double-contacting this client.
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() =>
                      setActionModal({ regular: item, mode: "snooze" })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold bg-neutral-quaternary hover:bg-neutral-quaternary/80 text-dark-1 border border-neutral-tertiary cursor-pointer transition-colors"
                  >
                    <BellOff className="w-3 h-3" />
                    Snooze
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  Temporarily hide this client (e.g. traveling, injured, or taking a break) until a chosen date.
                </TooltipContent>
              </Tooltip>
            </div>
          );
        },
      },
    ],
    [undoingActionId]
  );

  // Handle 403 / error on flexologists list (e.g. NO_LOCATIONS)
  const flexErrMessage =
    (flexError as { response?: { data?: { message?: string } } })?.response?.data
      ?.message || "";
  const gridErrMessage =
    (gridError as { response?: { data?: { message?: string } } })?.response?.data
      ?.message || "";

  const locationOptions = useMemo(
    () => [
      { value: "", label: "All Locations" },
      ...coveredLocations.map((loc) => ({
        value: loc.normalized_location_name || loc.location_name || "",
        label: loc.location_name || loc.normalized_location_name || "Location",
      })),
    ],
    [coveredLocations]
  );

  const flexologistOptions = useMemo(
    () =>
      visibleFlexologists.map((f) => ({
        value: f.name,
        label: f.has_upcoming ? f.full_name || f.name : `${f.full_name || f.name} (no upcoming)`,
      })),
    [visibleFlexologists]
  );

  const renderDayCard = (day: NonNullable<typeof gridData>["days"][number]) => {
    const isDayOff =
      day.day_off || (day.inferred_shift === null && day.bookings.length === 0);
    const unscheduledBookings = day.bookings.filter(
      (b) => b.start_minutes === null
    );
    const scheduledBookings = day.bookings.filter(
      (b) => b.start_minutes !== null
    );

    return (
      <div
        key={day.date}
        className={`rounded-2xl border overflow-hidden flex flex-col bg-white transition-all ${day.is_today
          ? "border-primary-base ring-1 ring-primary-base/30 shadow-xs"
          : "border-neutral-tertiary"
          } ${day.is_past ? "opacity-85" : ""}`}
      >
        {/* Day Header */}
        <div
          className={`px-3 py-2.5 border-b ${day.is_today
            ? "bg-primary-base/10 border-primary-base/20"
            : isDayOff
              ? "bg-neutral-quaternary/60 border-neutral-tertiary"
              : "bg-neutral-quaternary/30 border-neutral-tertiary"
            }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span
              className={`text-xs font-extrabold ${day.is_today ? "text-primary-base" : "text-dark-1"
                }`}
            >
              {day.weekday.slice(0, 3)}, {formatShortDate(day.date)}
            </span>
            {day.is_today && (
              <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-primary-base text-white">
                Today
              </span>
            )}
          </div>
          <div className="text-[10px] text-grey-5 font-medium mt-0.5 flex items-center gap-1">
            {isDayOff ? (
              <>
                <CalendarOff className="w-3 h-3 text-grey-2" />
                <span>Day off</span>
              </>
            ) : day.inferred_shift ? (
              <>
                <Clock className="w-3 h-3 text-primary-base" />
                <span>
                  {day.inferred_shift.start} - {day.inferred_shift.end}
                </span>
              </>
            ) : (
              <span>{day.bookings.length} booked</span>
            )}
          </div>
        </div>

        {/* Day Body */}
        <div
          className={`p-2.5 space-y-2 flex-1 min-h-[200px] ${isDayOff ? "bg-neutral-quaternary/25" : "bg-white"
            }`}
        >
          {unscheduledBookings.length > 0 && (
            <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
              <p className="text-[9px] font-black uppercase text-amber-800">
                Unscheduled
              </p>
              {unscheduledBookings.map((b, idx) => (
                <p
                  key={b.booking_id || `${day.date}-u-${idx}`}
                  className="text-[11px] font-bold text-amber-950 truncate"
                >
                  {b.client_name || "Client"}
                </p>
              ))}
            </div>
          )}

          {scheduledBookings.map((b, idx) => (
            <div
              key={b.booking_id || `${day.date}-b-${idx}`}
              className="p-2 rounded-xl bg-primary-base/10 border border-primary-base/25 text-[11px] space-y-0.5"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-extrabold text-dark-1 truncate">
                  {b.client_name || "Booked"}
                </span>
                {b.first_timer && (
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-amber-100 text-amber-800 shrink-0">
                    Intro
                  </span>
                )}
              </div>
              <p className="text-[10px] text-primary-base font-bold">
                {b.start_time || ""}
                {b.duration_mins ? ` · ${b.duration_mins}m` : ""}
              </p>
              {b.workout_type && (
                <p className="text-[10px] text-grey-5 truncate">
                  {b.workout_type}
                </p>
              )}
            </div>
          ))}

          {/* Clickable Missing Regular Ghost Cards */}
          {missingEnabled && showMissing &&
            day.missing_slot_suggestions.map((m, idx) => {
              const urgencyClass =
                m.urgency === "high"
                  ? "border-amber-400 bg-amber-50/70 hover:bg-amber-50 text-amber-950"
                  : m.urgency === "medium"
                    ? "border-primary-base/60 bg-primary-base/5 hover:bg-primary-base/10 text-dark-1"
                    : "border-slate-300 bg-slate-50/70 hover:bg-slate-100/70 text-slate-700";

              return (
                <button
                  key={`${m.client_id || m.client_name}-${idx}`}
                  type="button"
                  onClick={() =>
                    setActionModal({ regular: m, mode: "reached_out" })
                  }
                  className={`w-full text-left p-2 rounded-xl border border-dashed text-[11px] space-y-0.5 transition-all cursor-pointer ${urgencyClass}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-extrabold truncate">
                      {m.client_name}
                    </span>
                    <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-white/80 shrink-0">
                      Action
                    </span>
                  </div>
                  <p className="text-[10px] opacity-80 truncate">
                    Usually {m.usual_time || "this day"} ·{" "}
                    {m.days_since_last_visit}d ago
                  </p>
                  {m.outreach && (
                    <span className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-white border border-current/20">
                      {m.outreach.action_type === "reached_out"
                        ? `Reached out${m.outreach.desk_staff_name ? ` (${m.outreach.desk_staff_name})` : ""}`
                        : m.outreach.desk_status === "done"
                          ? "Desk done"
                          : m.outreach.desk_status === "dismissed"
                            ? "Desk dismissed"
                            : "In Handoff Queue"}
                    </span>
                  )}
                </button>
              );
            })}

          {/* Cancellations Overlay */}
          {showCancellations &&
            day.cancellations.map((c, idx) => (
              <div
                key={c.booking_id || `${day.date}-c-${idx}`}
                className="p-2 rounded-xl bg-rose-50/80 border border-rose-200 text-[11px] text-rose-900"
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="font-bold line-through truncate">
                    {c.client_name || "Cancelled"}
                  </p>
                  {c.rebooked_this_week && (
                    <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                      Rebooked
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-rose-700 truncate">
                  {c.start_time || ""} {c.status || "Cancelled"}
                </p>
              </div>
            ))}

          {day.open_slots.length > 0 && (
            <div className="pt-1 border-t border-dashed border-neutral-tertiary">
              <Tooltip>
                <TooltipTrigger asChild>
                  <p className="inline-flex items-center gap-1 text-[10px] text-grey-5 font-semibold cursor-help">
                    <span>
                      {day.open_slots.length} open{" "}
                      {day.open_slots.length === 1 ? "slot" : "slots"}
                    </span>
                    <Info className="w-3 h-3 text-grey-2" />
                  </p>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs space-y-1">
                  <p className="font-bold">
                    Unbooked gaps (25+ min) inside this flexologist&apos;s shift:
                  </p>
                  <ul className="space-y-0.5 text-[11px]">
                    {day.open_slots.slice(0, 6).map((slot, idx) => (
                      <li key={idx}>
                        {slot.start_time} - {slot.end_time} ({slot.duration_mins}m)
                      </li>
                    ))}
                    {day.open_slots.length > 6 && (
                      <li>+{day.open_slots.length - 6} more gaps</li>
                    )}
                  </ul>
                </TooltipContent>
              </Tooltip>
            </div>
          )}

          {!isDayOff &&
            day.bookings.length === 0 &&
            (!missingEnabled || !showMissing || day.missing_slot_suggestions.length === 0) &&
            (!showCancellations || day.cancellations.length === 0) && (
              <p className="text-[11px] text-grey-2 text-center py-6 font-medium">
                No sessions
              </p>
            )}
        </div>
      </div>
    );
  };

  if (flexLoading && !flexRes) {
    return <GridLoadingSkeleton />;
  }

  if (flexError) {
    return (
      <div className="bg-white p-8 rounded-3xl border border-rose-200 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
        <h3 className="text-base font-extrabold text-dark-1">
          Unable to load studio flexologists
        </h3>
        <p className="text-xs text-grey-5 max-w-md mx-auto">
          {flexErrMessage ||
            "Your Front Desk account may not have active studio locations assigned."}
        </p>
        <button
          type="button"
          onClick={() => refetchFlexologists()}
          className="px-4 py-2 rounded-xl bg-primary-base text-white text-xs font-extrabold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (allFlexologists.length === 0) {
    return (
      <div className="bg-white p-10 rounded-3xl border border-neutral-tertiary text-center space-y-2">
        <CalendarDays className="w-8 h-8 text-grey-2 mx-auto" />
        <h3 className="text-base font-extrabold text-dark-1">
          No flexologists found for your covered studios
        </h3>
        <p className="text-xs text-grey-5 max-w-md mx-auto">
          Once flexologists have upcoming bookings or recent session history at your studio locations, their Week Grids will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Controls Bar Card */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-neutral-tertiary shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          {/* Location + Flexologist Dropdowns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 max-w-xl">
            {coveredLocations.length > 1 && (
              <FilterDropdown
                label="Studio Location"
                value={selectedLocation}
                options={locationOptions}
                onChange={(val) => setSelectedLocation(val)}
                showSearch={coveredLocations.length > 6}
                disableSort={true}
              />
            )}
            <FilterDropdown
              label="Flexologist"
              value={selectedFlexName}
              options={flexologistOptions}
              onChange={(val) => setSelectedFlexName(val)}
              showSearch={visibleFlexologists.length > 5}
              disableSort={true}
              placeholder="Select flexologist..."
            />
          </div>

          {/* Week Switcher + Toggles + Refresh */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center bg-neutral-quaternary/50 border border-neutral-tertiary rounded-xl p-1">
              <button
                type="button"
                disabled={!gridData}
                onClick={() =>
                  gridData && setWeekStart(addDaysIso(gridData.week_start, -7))
                }
                className="p-1.5 rounded-lg hover:bg-white text-dark-1 cursor-pointer disabled:opacity-40"
                aria-label="Previous week"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 text-xs font-extrabold text-dark-1 whitespace-nowrap">
                {gridData
                  ? formatWeekRange(gridData.week_start, gridData.week_end)
                  : "Current Week"}
              </span>
              <button
                type="button"
                disabled={!gridData}
                onClick={() =>
                  gridData && setWeekStart(addDaysIso(gridData.week_start, 7))
                }
                className="p-1.5 rounded-lg hover:bg-white text-dark-1 cursor-pointer disabled:opacity-40"
                aria-label="Next week"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {weekStart && (
              <button
                type="button"
                onClick={() => setWeekStart(undefined)}
                className="px-3 py-2 rounded-xl text-xs font-extrabold bg-white border border-neutral-tertiary text-primary-base hover:bg-primary-base/10 cursor-pointer"
              >
                This Week
              </button>
            )}

            {missingEnabled && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setShowMissing((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${showMissing
                      ? "bg-amber-50 text-amber-800 border-amber-300"
                      : "bg-white text-grey-5 border-neutral-tertiary hover:bg-neutral-quaternary/50"
                      }`}
                  >
                    {showMissing ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                    Missing Regulars
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  Show or hide dashed missing-regular suggestion cards on the 7-day grid.
                </TooltipContent>
              </Tooltip>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setShowCancellations((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${showCancellations
                    ? "bg-rose-50 text-rose-700 border-rose-300"
                    : "bg-white text-grey-5 border-neutral-tertiary hover:bg-neutral-quaternary/50"
                    }`}
                >
                  {showCancellations ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                  Cancellations
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                Show or hide cancelled and rescheduled sessions overlaid on the 7-day grid.
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* Sync Freshness + Stale Warning */}
        {gridData && missingEnabled && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-tertiary/60 text-[11px] text-grey-5">
            <span className="font-medium">
              Click any dashed missing-regular card on the grid or use the outreach table below to log reach-outs or snooze clients.
            </span>

          </div>
        )}

        {gridData?.stale && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-900 font-semibold">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Schedule data is over 36 hours old. Some recent ClubReady bookings may not be reflected yet.
            </span>
          </div>
        )}
      </div>

      {/* Grid Content */}
      {gridError && !gridData ? (
        <div className="bg-white p-8 rounded-3xl border border-rose-200 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
          <p className="text-sm font-extrabold text-dark-1">
            Could not load Week Grid
          </p>
          <p className="text-xs text-grey-5">
            {gridErrMessage || "Please try refreshing or selecting another flexologist."}
          </p>
          <button
            type="button"
            onClick={() => refetchGrid()}
            className="px-4 py-2 rounded-xl bg-primary-base text-white text-xs font-extrabold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : gridLoading || gridFetching ? (
        <GridLoadingSkeleton />
      ) : gridData ? (
        <>
          {/* KPI Summary Cards (Booked, Open Gaps, optional Regulars & Missing, Cancellations) */}
          <div
            className={`grid grid-cols-2 ${
              missingEnabled ? "lg:grid-cols-4" : "lg:grid-cols-3"
            } gap-4`}
          >
            <div className="bg-white p-5 rounded-2xl border border-neutral-tertiary shadow-2xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-primary-base/10 text-primary-base flex items-center justify-center shrink-0 border border-primary-base/20">
                <CalendarCheck2 className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-[11px] font-black uppercase tracking-wider text-primary-base truncate">
                    Booked
                  </p>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="w-3.5 h-3.5 text-primary-base/75 cursor-help shrink-0" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">
                      Total scheduled sessions for this flexologist during the selected Sunday-Saturday week.
                    </TooltipContent>
                  </Tooltip>
                </div>
                <h3 className="text-2xl font-black text-dark-1 mt-0.5">
                  {gridData.summary.total_bookings}
                </h3>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-neutral-tertiary shadow-2xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0 border border-sky-200">
                <Clock className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-[11px] font-black uppercase tracking-wider text-sky-800 truncate">
                    Open Gaps
                  </p>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="w-3.5 h-3.5 text-sky-700/75 cursor-help shrink-0" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">
                      Unbooked openings of 25 minutes or longer inside this flexologist&apos;s shift hours where a client can be booked.
                    </TooltipContent>
                  </Tooltip>
                </div>
                <h3 className="text-2xl font-black text-dark-1 mt-0.5">
                  {gridData.summary.total_open_slots}
                </h3>
              </div>
            </div>

            {missingEnabled && (
            <div className="bg-white p-5 rounded-2xl border border-neutral-tertiary shadow-2xs flex items-center gap-4">
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${gridData.summary.missing_total > 0
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                  }`}
              >
                <Users className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-[11px] font-black uppercase tracking-wider text-amber-800 truncate">
                    Regulars
                  </p>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="w-3.5 h-3.5 text-amber-700/80 cursor-help shrink-0" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">
                      Booked regulars out of total recurring regulars this week, plus how many missing regulars still need outreach.
                    </TooltipContent>
                  </Tooltip>
                </div>
                <div className="flex items-baseline gap-2 flex-wrap mt-0.5">
                  <h3 className="text-2xl font-black text-dark-1">
                    {gridData.summary.regulars_booked} /{" "}
                    {gridData.summary.regulars_total}
                  </h3>
                  {gridData.summary.missing_total > 0 ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800 border border-amber-200">
                      {gridData.summary.missing_total} missing
                    </span>
                  ) : gridData.summary.regulars_total > 0 ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      All booked
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
            )}

            <div className="bg-white p-5 rounded-2xl border border-neutral-tertiary shadow-2xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0 border border-rose-200">
                <XCircle className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-[11px] font-black uppercase tracking-wider text-rose-800 truncate">
                    Cancellations
                  </p>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="w-3.5 h-3.5 text-rose-700/80 cursor-help shrink-0" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">
                      Cancelled or rescheduled sessions logged on this flexologist&apos;s schedule for the selected week.
                    </TooltipContent>
                  </Tooltip>
                </div>
                <h3 className="text-2xl font-black text-dark-1 mt-0.5">
                  {gridData.summary.total_cancellations}
                </h3>
              </div>
            </div>
          </div>

          {/* 7-Day Week Grid (Desktop Grid + Mobile Day Pill Switcher) */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-neutral-tertiary shadow-xs space-y-4">
            {/* Mobile Day Strip (< md) */}
            <div className="md:hidden space-y-3">
              <div className="grid grid-cols-7 gap-1">
                {gridData.days.map((day, idx) => {
                  const active = idx === mobileDayIdx;
                  const hasMissing = missingEnabled && day.missing_slot_suggestions.length > 0;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => setMobileDayIdx(idx)}
                      className={`py-2 px-1 rounded-xl border text-center transition-all cursor-pointer ${active
                        ? "bg-primary-base text-white border-primary-base shadow-2xs"
                        : "bg-white text-dark-1 border-neutral-tertiary"
                        }`}
                    >
                      <p className="text-[10px] font-extrabold">
                        {day.weekday.slice(0, 3)}
                      </p>
                      <p className="text-xs font-black mt-0.5">
                        {day.date.slice(8)}
                      </p>
                      <div className="flex items-center justify-center gap-0.5 mt-1">
                        {day.bookings.length > 0 && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${active ? "bg-white" : "bg-primary-base"
                              }`}
                          />
                        )}
                        {hasMissing && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${active ? "bg-amber-200" : "bg-amber-500"
                              }`}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
              {gridData.days[mobileDayIdx] &&
                renderDayCard(gridData.days[mobileDayIdx])}
            </div>

            {/* Desktop 7-Column Grid (md+) */}
            <div className="hidden md:grid md:grid-cols-4 xl:grid-cols-7 gap-2.5">
              {gridData.days.map((day) => renderDayCard(day))}
            </div>
          </div>

          {/* Actionable Missing Regulars Table Card */}
          {missingEnabled && (
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-neutral-tertiary shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-dark-1">
                  Missing Regulars This Week ({allMissingRows.length})
                </h2>
                <p className="text-xs text-grey-5 mt-0.5 font-medium">
                  Take proactive outreach action for{" "}
                  <strong className="text-dark-1">
                    {activeFlexologist?.full_name ||
                      gridData.flexologist ||
                      selectedFlexName}
                  </strong>
                  &apos;s regular clients directly from Front Desk.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Filter Pills */}
                <div className="inline-flex items-center gap-1 p-1 bg-neutral-quaternary/40 border border-neutral-tertiary rounded-xl">
                  {(
                    [
                      { id: "all", label: `All (${allMissingRows.length})` },
                      {
                        id: "slot",
                        label: `On Grid (${gridData.summary.missing_slot_count})`,
                      },
                      {
                        id: "flexible",
                        label: `Flexible (${gridData.summary.missing_flexible_count})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMissingFilterTab(tab.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${missingFilterTab === tab.id
                        ? "bg-primary-base text-white shadow-2xs"
                        : "text-grey-5 hover:text-dark-1"
                        }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {gridData.booked_elsewhere.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowBookedElsewhereList((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-quaternary/60 hover:bg-neutral-quaternary border border-neutral-tertiary text-xs font-bold text-dark-1 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-primary-base" />
                    {gridData.booked_elsewhere.length} booked elsewhere
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${showBookedElsewhereList ? "rotate-180" : ""
                        }`}
                    />
                  </button>
                )}

                {gridData.snoozed && gridData.snoozed.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowSnoozedList((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-quaternary/60 hover:bg-neutral-quaternary border border-neutral-tertiary text-xs font-bold text-dark-1 cursor-pointer"
                  >
                    <BellOff className="w-3.5 h-3.5 text-grey-5" />
                    {gridData.snoozed.length} snoozed
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${showSnoozedList ? "rotate-180" : ""
                        }`}
                    />
                  </button>
                )}
              </div>
            </div>

            {/* Collapsible Booked Elsewhere */}
            {showBookedElsewhereList &&
              gridData.booked_elsewhere.length > 0 && (
                <div className="p-4 rounded-2xl bg-neutral-quaternary/30 border border-neutral-tertiary space-y-2.5">
                  <p className="text-xs font-extrabold text-dark-1">
                    Booked with another flexologist this week
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {gridData.booked_elsewhere.map((b, idx) => (
                      <div
                        key={`${b.client_id || b.client_name}-${idx}`}
                        className="p-3 rounded-xl bg-white border border-neutral-tertiary text-xs"
                      >
                        <p className="font-bold text-dark-1">{b.client_name}</p>
                        <p className="text-[11px] text-grey-5 mt-0.5">
                          {formatShortDate(b.date)}
                          {b.start_time ? ` at ${b.start_time}` : ""}
                          {b.other_flexologist
                            ? ` with ${b.other_flexologist}`
                            : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Collapsible Snoozed with Un-snooze + Staff Attribution */}
            {showSnoozedList &&
              gridData.snoozed &&
              gridData.snoozed.length > 0 && (
                <div className="p-4 rounded-2xl bg-neutral-quaternary/30 border border-neutral-tertiary space-y-2.5">
                  <p className="text-xs font-extrabold text-dark-1">
                    Snoozed Regulars
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {gridData.snoozed.map((s) => {
                      const isUndoing = undoingActionId === s.action_id;
                      return (
                        <div
                          key={s.action_id}
                          className="p-3 rounded-xl bg-white border border-neutral-tertiary flex items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-dark-1 truncate">
                              {s.client_name}
                            </p>
                            <p className="text-[11px] text-grey-5 mt-0.5">
                              Until {formatShortDate(s.snooze_until)}
                              {s.reason_label ? ` (${s.reason_label})` : ""}
                            </p>
                            {s.desk_staff_name && (
                              <p className="text-[10px] text-primary-base font-semibold mt-0.5">
                                By {s.desk_staff_name}
                              </p>
                            )}
                            {s.note && (
                              <p className="text-[10px] text-grey-5 mt-0.5 truncate">
                                {s.note}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={isUndoing}
                            onClick={() => handleUndoAction(s.action_id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-neutral-quaternary hover:bg-primary-base/10 text-dark-1 hover:text-primary-base cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {isUndoing ? (
                              <Spinner className="w-3 h-3" />
                            ) : (
                              <RotateCcw className="w-3 h-3" />
                            )}
                            Un-snooze
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            <DataTable
              columns={missingColumns}
              data={paginatedMissingRows}
              enableSorting={true}
              rowId={(row) => row.id}
              pagination={{
                pageIndex: validTablePage - 1,
                pageSize: tablePageSize,
                pageCount: totalTablePages,
                totalCount: filteredMissingRows.length,
                onPaginationChange: (next) => setTablePage(next.pageIndex + 1),
              }}
              emptyMessage={
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-sm font-extrabold text-dark-1">
                    {gridData.summary.regulars_total > 0
                      ? "All regulars are booked for this week"
                      : "Not enough visit history yet for this flexologist"}
                  </p>
                  <p className="text-xs text-grey-5 max-w-md mx-auto">
                    Switch weeks or pick another flexologist above to check upcoming gaps.
                  </p>
                </div>
              }
            />
          </div>
          )}
        </>
      ) : null}

      {/* Front Desk Outreach Action Modal */}
      {missingEnabled && (
        <FrontDeskOutreachActionModal
          regular={actionModal?.regular ?? null}
          initialMode={actionModal?.mode ?? "reached_out"}
          flexologist={activeFlexologist}
          flexologistName={gridData?.flexologist || selectedFlexName}
          weekStart={gridData?.week_start || ""}
          weekEnd={gridData?.week_end || ""}
          today={gridData?.today || new Date().toISOString().slice(0, 10)}
          staffList={staffList}
          defaultStaffId={defaultStaffId}
          isSubmitting={createActionMutation.isPending}
          isUndoing={undoActionMutation.isPending}
          onClose={() => setActionModal(null)}
          onSubmit={async (body) => {
            await createActionMutation.mutateAsync(body);
          }}
          onUndo={async (actionId, staffId) => {
            await handleUndoAction(actionId, staffId);
          }}
        />
      )}
    </div>
  );
};
