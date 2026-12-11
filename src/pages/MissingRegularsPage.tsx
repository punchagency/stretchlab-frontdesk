import React, { useEffect, useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Info,
  MapPin,
  Phone,
  RotateCcw,
  Search,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { DataTable, FilterDropdown, Spinner } from "../components/shared";
import { FrontDeskWeekGridSection } from "../components/missingRegulars/FrontDeskWeekGridSection";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../components/ui/tooltip";
import { getDeskStaff } from "../service/clientActions";
import { renderSuccessToast } from "../utils/toast";
import {
  useDeskMissingRegulars,
  useUpdateDeskMissingRegular,
} from "../hooks/useMissingRegulars";
import { useFeatures } from "../hooks/useFeatures";
import type {
  DeskHandoffStatus,
  DeskMissingRegularItem,
} from "../types/missingRegulars";

type QueueTab = "open" | "booked" | "done" | "dismissed" | "all";

const DAY_OPTIONS = [
  { value: 7, label: "7d" },
  { value: 14, label: "14d" },
  { value: 30, label: "30d" },
  { value: 90, label: "90d" },
] as const;

const getInitials = (name?: string | null) => {
  if (!name) return "??";
  const parts = name.trim().split(" ");
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
};

const formatShortDate = (isoDate: string | null | undefined): string => {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
};

const formatRelativeTime = (isoStamp: string | null | undefined): string => {
  if (!isoStamp) return "";
  const normalized = isoStamp.endsWith("Z") ? isoStamp : `${isoStamp}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return "";
  const diffMins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const hrs = Math.round(diffMins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
};

export const MissingRegularsPage: React.FC = () => {
  const { has: hasFeature, isLoaded: featuresLoaded } = useFeatures();
  const hasWeekGrid = hasFeature("flexologist_week_grid");
  const hasMissingRegulars = hasFeature("missing_regulars");

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedView =
    searchParams.get("view") === "queue" ? "queue" : "week-grid";
  const activeView: "week-grid" | "queue" =
    requestedView === "queue"
      ? hasMissingRegulars
        ? "queue"
        : "week-grid"
      : hasWeekGrid
        ? "week-grid"
        : "queue";

  const setActiveView = (view: "week-grid" | "queue") => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (view === "week-grid") next.delete("view");
        else next.set("view", view);
        return next;
      },
      { replace: true }
    );
  };

  const [days, setDays] = useState<number>(14);
  const [activeTab, setActiveTab] = useState<QueueTab>("open");
  const [selectedLocation, setSelectedLocation] = useState<string>("");
  const [selectedFlexologist, setSelectedFlexologist] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const pageSize = 15;

  // Modal state for Mark Done / Dismiss with staff_id + desk_note
  const [actionModal, setActionModal] = useState<{
    item: DeskMissingRegularItem;
    targetStatus: DeskHandoffStatus;
  } | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState<string>("");
  const [deskNote, setDeskNote] = useState<string>("");

  // Fetch status="all" so counts across every status tab stay accurate (only when missing_regulars is enabled)
  const { data, isLoading, isFetching, error, refetch } =
    useDeskMissingRegulars("all", days, hasMissingRegulars);

  const { data: deskStaffRes } = useQuery({
    queryKey: ["frontdesk-staff"],
    queryFn: () => getDeskStaff(),
    staleTime: 5 * 60 * 1000,
  });

  const staffList = useMemo(
    () => deskStaffRes?.data?.staff || [],
    [deskStaffRes?.data?.staff]
  );
  const defaultStaffId = deskStaffRes?.data?.default_staff_id ?? null;

  // Reset deskNote only when opening/switching the modal item (never while typing)
  useEffect(() => {
    if (actionModal) {
      setDeskNote(actionModal.item.desk_note || "");
    }
  }, [actionModal?.item.id, actionModal?.targetStatus]);

  // Pre-select default staff member when modal opens or staff list resolves
  useEffect(() => {
    if (actionModal && !selectedStaffId) {
      const initialId =
        defaultStaffId != null
          ? String(defaultStaffId)
          : staffList[0]?.id
            ? String(staffList[0].id)
            : "";
      if (initialId) setSelectedStaffId(initialId);
    }
  }, [actionModal, defaultStaffId, staffList, selectedStaffId]);

  const updateMutation = useUpdateDeskMissingRegular();

  const allItems = data?.items || [];

  const locationOptions = useMemo(() => {
    return Array.from(
      new Set(allItems.map((i) => i.location).filter(Boolean) as string[])
    ).sort();
  }, [allItems]);

  const flexologistOptions = useMemo(() => {
    return Array.from(
      new Set(
        allItems.map((i) => i.flexologist_name).filter(Boolean) as string[]
      )
    ).sort();
  }, [allItems]);

  // Scoped items before tab filter
  const scopedItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (selectedLocation && item.location !== selectedLocation) {
        return false;
      }
      if (
        selectedFlexologist &&
        item.flexologist_name !== selectedFlexologist
      ) {
        return false;
      }
      if (q) {
        const hay = [
          item.client_name,
          item.phone,
          item.flexologist_name,
          item.reason_label,
          item.note,
          item.desk_note,
          item.location,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, selectedLocation, selectedFlexologist, search]);

  const stats = useMemo(() => {
    const open = scopedItems.filter((i) => i.desk_status === "open").length;
    const booked = scopedItems.filter((i) => i.booked_since_handoff).length;
    const done = scopedItems.filter((i) => i.desk_status === "done").length;
    const dismissed = scopedItems.filter(
      (i) => i.desk_status === "dismissed"
    ).length;
    const openNeedsOutreach = scopedItems.filter(
      (i) => i.desk_status === "open" && !i.booked_since_handoff
    ).length;
    return {
      total: scopedItems.length,
      open,
      booked,
      done,
      dismissed,
      openNeedsOutreach,
    };
  }, [scopedItems]);

  const filteredItems = useMemo(() => {
    const list = scopedItems.filter((item) => {
      if (activeTab === "open") return item.desk_status === "open";
      if (activeTab === "booked") return item.booked_since_handoff;
      if (activeTab === "done") return item.desk_status === "done";
      if (activeTab === "dismissed") return item.desk_status === "dismissed";
      return true;
    });

    return [...list].sort((a, b) => {
      if (activeTab === "open") {
        if (a.booked_since_handoff !== b.booked_since_handoff) {
          return a.booked_since_handoff ? 1 : -1;
        }
      }
      return (b.created_at || "").localeCompare(a.created_at || "");
    });
  }, [scopedItems, activeTab]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const validPage = Math.min(Math.max(1, page), totalPages);
  const paginatedItems = useMemo(() => {
    const start = (validPage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, validPage, pageSize]);

  const handleCopyPhone = (phone: string, clientName: string) => {
    navigator.clipboard?.writeText(phone).then(() => {
      renderSuccessToast(`Copied ${clientName}'s phone number.`);
    });
  };

  const handleQuickReopen = async (item: DeskMissingRegularItem) => {
    try {
      await updateMutation.mutateAsync({
        actionId: item.id,
        clientName: item.client_name,
        body: {
          desk_status: "open",
          desk_note: item.desk_note || null,
        },
      });
    } catch {
      // Error toast handled by mutation onError
    }
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    const parsedStaffId = selectedStaffId ? Number(selectedStaffId) : null;
    try {
      await updateMutation.mutateAsync({
        actionId: actionModal.item.id,
        clientName: actionModal.item.client_name,
        body: {
          desk_status: actionModal.targetStatus,
          desk_note: deskNote.trim() ? deskNote.trim().slice(0, 500) : null,
          staff_id: Number.isFinite(parsedStaffId) ? parsedStaffId : null,
        },
      });
      setActionModal(null);
    } catch {
      // Error toast handled by mutation onError
    }
  };

  const columns = useMemo<ColumnDef<DeskMissingRegularItem, any>[]>(
    () => [
      {
        header: "Client",
        cell: ({ row }) => {
          const item = row.original;
          const isBooked = item.booked_since_handoff;
          return (
            <div className="flex items-start gap-3 py-1">
              <div
                className={`w-9 h-9 rounded-2xl flex items-center justify-center font-black text-xs shrink-0 border ${
                  isBooked
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                    : "bg-primary-base/10 text-primary-base border-primary-base/20"
                }`}
              >
                {getInitials(item.client_name)}
              </div>
              <div className="space-y-1 min-w-0">
                <p className="font-extrabold text-dark-1 text-xs">
                  {item.client_name}
                </p>
                {item.phone && (
                  <div className="flex items-center gap-2 text-[11px] text-grey-5 font-mono">
                    <a
                      href={`tel:${item.phone}`}
                      className="inline-flex items-center gap-1 hover:text-primary-base font-semibold"
                    >
                      <Phone className="w-3 h-3 text-primary-base" />
                      {item.phone}
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyPhone(item.phone!, item.client_name)
                      }
                      className="text-grey-2 hover:text-primary-base cursor-pointer"
                      title="Copy phone number"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {isBooked && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-300 text-[10px] font-extrabold cursor-help">
                        <CalendarCheck2 className="w-3 h-3 shrink-0" />
                        Booked
                        {item.next_booking
                          ? ` ${formatShortDate(item.next_booking.date)}${
                              item.next_booking.start_time
                                ? ` ${item.next_booking.start_time}`
                                : ""
                            }`
                          : " since handoff"}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">
                      Live ClubReady check shows this client already booked
                      {item.next_booking?.flexologist
                        ? ` with ${item.next_booking.flexologist}`
                        : ""}{" "}
                      since being flagged. No outreach needed; you can mark Done.
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
            </div>
          );
        },
      },
      {
        header: "Flagged By & Studio",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-1">
              <p className="text-xs font-extrabold text-dark-1">
                {item.flexologist_name || "Flexologist"}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {item.location && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-dark-1 bg-neutral-quaternary px-2 py-0.5 rounded-lg border border-neutral-tertiary">
                    <MapPin className="w-3 h-3 text-grey-2 shrink-0" />
                    {item.location}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-[10px] text-grey-5 font-medium">
                  <Clock className="w-3 h-3" />
                  {formatRelativeTime(item.created_at)}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        header: "Usual Slot & Note",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-1 max-w-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {(item.suggested_date || item.suggested_time) && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-neutral-quaternary border border-neutral-tertiary text-[11px] font-extrabold text-dark-1">
                    {formatShortDate(item.suggested_date)}
                    {item.suggested_time ? ` · ${item.suggested_time}` : ""}
                  </span>
                )}
                {item.reason_label && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-primary-base/10 text-primary-base border border-primary-base/20 text-[10px] font-bold">
                    {item.reason_label}
                  </span>
                )}
              </div>
              {item.note && (
                <p className="text-[11px] text-grey-5 line-clamp-2">
                  {item.note}
                </p>
              )}
            </div>
          );
        },
      },
      {
        header: "Status",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-1 max-w-[200px]">
              {item.desk_status === "open" ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-extrabold">
                  Open
                </span>
              ) : item.desk_status === "done" ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-extrabold">
                  Done
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-neutral-quaternary text-grey-5 border border-neutral-tertiary text-[11px] font-extrabold">
                  Dismissed
                </span>
              )}
              {item.desk_status !== "open" && item.desk_staff_name && (
                <p className="text-[10px] text-grey-5 font-semibold">
                  by {item.desk_staff_name}
                </p>
              )}
              {item.desk_note && (
                <p className="text-[10px] text-grey-5 line-clamp-2">
                  {item.desk_note}
                </p>
              )}
            </div>
          );
        },
      },
      {
        header: "Action",
        size: 180,
        cell: ({ row }) => {
          const item = row.original;
          if (item.desk_status === "open") {
            return (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActionModal({ item, targetStatus: "done" })}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary-base hover:bg-primary-base/90 text-white font-extrabold text-xs shadow-2xs transition-all active:scale-95 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Done</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActionModal({ item, targetStatus: "dismissed" })
                  }
                  className="inline-flex items-center px-2.5 py-1.5 rounded-xl border border-neutral-tertiary bg-white hover:bg-neutral-quaternary text-dark-1 font-extrabold text-xs shadow-2xs transition-all active:scale-95 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            );
          }

          return (
            <button
              type="button"
              disabled={updateMutation.isPending}
              onClick={() => handleQuickReopen(item)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-tertiary bg-white hover:bg-neutral-quaternary text-dark-1 font-extrabold text-xs shadow-2xs transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reopen</span>
            </button>
          );
        },
      },
    ],
    [updateMutation.isPending]
  );

  return (
    <div className="flex-1 w-full min-h-screen p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Top Header Card (matches ClientIntakesPage & AbleCarePage) */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-neutral-tertiary shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-black uppercase tracking-widest text-primary-base bg-primary-base/10 px-2.5 py-1 rounded-full border border-primary-base/20 flex items-center gap-1">
                <Users className="w-3 h-3" />
                FrontDesk Portal · Outreach
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-dark-1 tracking-tight">
              Schedule &amp; Outreach
            </h1>
            <p className="text-grey-5 text-xs sm:text-sm mt-1 font-medium">
              {activeView === "week-grid"
                ? "Inspect any flexologist's Week Grid across your studios, spot open gaps and cancellations, and log outreach directly."
                : "Follow up on regular clients flagged by flexologists from their Week Grid who need help getting back on the schedule."}
            </p>
          </div>

          {activeView === "queue" && hasMissingRegulars && (
            <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-auto flex-wrap">
              {/* Timeframe pill toggle */}
              <div className="flex items-center gap-1 p-1 bg-neutral-quaternary/40 border border-neutral-tertiary rounded-xl">
                {DAY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setDays(opt.value);
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                      days === opt.value
                        ? "bg-primary-base text-white shadow-2xs"
                        : "text-grey-5 hover:text-dark-1 hover:bg-white/60"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Top View Switcher: Studio Week Grid & Actions (First) vs Handoff Queue */}
        {hasWeekGrid && hasMissingRegulars && (
          <div className="flex items-center gap-1.5 p-1 bg-neutral-quaternary/50 border border-neutral-tertiary rounded-2xl w-fit flex-wrap">
            <button
              type="button"
              onClick={() => setActiveView("week-grid")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                activeView === "week-grid"
                  ? "bg-white text-primary-base shadow-xs border border-neutral-tertiary/60"
                  : "text-grey-5 hover:text-dark-1"
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Studio Week Grid &amp; Actions</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView("queue")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                activeView === "queue"
                  ? "bg-white text-primary-base shadow-xs border border-neutral-tertiary/60"
                  : "text-grey-5 hover:text-dark-1"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Handoff Queue</span>
              {stats.open > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 leading-none">
                  {stats.open}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {featuresLoaded && !hasWeekGrid && !hasMissingRegulars ? (
        <Navigate to="/" replace />
      ) : activeView === "week-grid" && hasWeekGrid ? (
        <FrontDeskWeekGridSection
          staffList={staffList}
          defaultStaffId={defaultStaffId}
        />
      ) : hasMissingRegulars ? (
      <>
      {/* KPI Cards Grid (matches AbleCarePage exactly) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-neutral-tertiary shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-1">
              <p className="text-[11px] font-black uppercase tracking-wider text-amber-800">
                Needs Reach-Out
              </p>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Info className="w-3.5 h-3.5 text-amber-700/80 cursor-help" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  Open handoff requests where the client has not booked a session yet.
                </TooltipContent>
              </Tooltip>
            </div>
            <h3 className="text-2xl font-black text-dark-1 mt-0.5">
              {stats.openNeedsOutreach}
            </h3>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-neutral-tertiary shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
            <CalendarCheck2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-1">
              <p className="text-[11px] font-black uppercase tracking-wider text-emerald-800">
                Booked Since Handoff
              </p>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Info className="w-3.5 h-3.5 text-emerald-700/80 cursor-help" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  Clients who already scheduled an upcoming session in ClubReady after being sent to Front Desk.
                </TooltipContent>
              </Tooltip>
            </div>
            <h3 className="text-2xl font-black text-dark-1 mt-0.5">
              {stats.booked}
            </h3>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-neutral-tertiary shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-base/10 text-primary-base flex items-center justify-center shrink-0 border border-primary-base/20">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-primary-base">
              Completed
            </p>
            <h3 className="text-2xl font-black text-dark-1 mt-0.5">
              {stats.done}
            </h3>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-neutral-tertiary shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 border border-blue-200">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-blue-800">
              Total in Window
            </p>
            <h3 className="text-2xl font-black text-dark-1 mt-0.5">
              {stats.total}
            </h3>
          </div>
        </div>
      </div>

      {/* Main Filter & DataTable Card (matches AbleCarePage & ClientIntakesPage) */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-neutral-tertiary shadow-xs space-y-6">
        {/* Controls Toolbar */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-grey-2" />
              <input
                type="text"
                placeholder="Search client name, phone, flexologist, note..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-10 pr-4 py-2.5 bg-neutral-quaternary/50 border border-neutral-tertiary rounded-xl text-xs font-semibold text-dark-1 focus:outline-none focus:border-primary-base focus:bg-white transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-grey-2 hover:text-dark-1 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Location & Flexologist Filters */}
            <div className="flex flex-wrap items-center gap-3">
              {locationOptions.length > 1 && (
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-grey-2 shrink-0" />
                  <select
                    value={selectedLocation}
                    onChange={(e) => {
                      setSelectedLocation(e.target.value);
                      setPage(1);
                    }}
                    className="bg-neutral-quaternary/50 border border-neutral-tertiary rounded-xl px-3 py-2 text-xs font-semibold text-dark-1 focus:outline-none focus:border-primary-base transition-all cursor-pointer"
                  >
                    <option value="">All Locations</option>
                    {locationOptions.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {flexologistOptions.length > 1 && (
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-grey-2 shrink-0" />
                  <select
                    value={selectedFlexologist}
                    onChange={(e) => {
                      setSelectedFlexologist(e.target.value);
                      setPage(1);
                    }}
                    className="bg-neutral-quaternary/50 border border-neutral-tertiary rounded-xl px-3 py-2 text-xs font-semibold text-dark-1 focus:outline-none focus:border-primary-base transition-all cursor-pointer"
                  >
                    <option value="">All Flexologists</option>
                    {flexologistOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-neutral-quaternary/40 border border-neutral-tertiary rounded-xl w-fit">
            {(
              [
                { id: "open", label: "Open", count: stats.open },
                { id: "booked", label: "Already Booked", count: stats.booked },
                { id: "done", label: "Done", count: stats.done },
                { id: "dismissed", label: "Dismissed", count: stats.dismissed },
                { id: "all", label: "All", count: stats.total },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? "bg-primary-base text-white shadow-2xs"
                      : "text-grey-5 hover:text-dark-1 hover:bg-white/60"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-white text-grey-2 border border-neutral-tertiary/60"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Error Banner or Native DataTable */}
        {error && !data ? (
          <div className="py-12 text-center rounded-2xl border border-dashed border-neutral-tertiary">
            <p className="text-sm font-extrabold text-dark-1">
              Unable to load missing regulars queue
            </p>
            <p className="text-xs text-grey-5 mt-1">
              Please check your connection and try refreshing.
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-primary-base hover:bg-primary-base/90 text-white font-extrabold rounded-xl text-xs cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={paginatedItems}
            isLoading={isLoading || isFetching}
            enableSorting={false}
            rowId={(row) => String(row.id)}
            pagination={{
              pageIndex: validPage - 1,
              pageSize,
              pageCount: totalPages,
              totalCount: filteredItems.length,
              onPaginationChange: (next) => setPage(next.pageIndex + 1),
            }}
            emptyMessage={
              <div className="py-10 text-center space-y-1.5">
                <p className="text-sm font-extrabold text-dark-1">
                  {activeTab === "open"
                    ? "All caught up on open handoffs"
                    : "No handoff requests match your filters"}
                </p>
                <p className="text-xs text-grey-5 max-w-md mx-auto">
                  When flexologists click &quot;Ask Front Desk&quot; on a missing regular from their Week Grid, those requests will appear here.
                </p>
              </div>
            }
          />
        )}
      </div>
      </>
      ) : null}

      {/* Mark Done / Dismiss Modal */}
      {actionModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setActionModal(null)}
        >
          <div
            className="bg-white rounded-3xl border border-neutral-tertiary shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-gradient-to-r from-primary-base to-[#2b6f7a] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold">
                  {actionModal.targetStatus === "done"
                    ? "Mark Handoff Done"
                    : "Dismiss Handoff Request"}
                </h3>
                <p className="text-xs text-white/85 mt-0.5">
                  {actionModal.item.client_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAction} className="p-6 space-y-4">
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

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="desk-note-input"
                    className="text-xs font-bold text-dark-1"
                  >
                    Front Desk Note (optional)
                  </label>
                  <span className="text-[11px] text-grey-5">
                    {deskNote.length}/500
                  </span>
                </div>
                <textarea
                  id="desk-note-input"
                  rows={3}
                  maxLength={500}
                  value={deskNote}
                  onChange={(e) => setDeskNote(e.target.value)}
                  placeholder={
                    actionModal.targetStatus === "done"
                      ? "e.g. Left voicemail and sent SMS, rebooked for Thursday 11 AM."
                      : "e.g. Client is out of town until next month."
                  }
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-tertiary text-dark-1 placeholder:text-grey-5 focus:outline-none focus:ring-1 focus:ring-primary-base focus:border-primary-base resize-none"
                />
                <p className="text-[11px] text-grey-5 mt-1">
                  This note will be visible to{" "}
                  {actionModal.item.flexologist_name || "the flexologist"} on their Week Grid.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="px-4 py-2 rounded-xl bg-neutral-quaternary hover:bg-neutral-quaternary/80 text-dark-1 text-xs font-extrabold border border-neutral-tertiary transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="px-5 py-2 rounded-xl bg-primary-base hover:bg-primary-base/90 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                >
                  {updateMutation.isPending && <Spinner className="w-4 h-4" />}
                  {actionModal.targetStatus === "done"
                    ? "Confirm Done"
                    : "Confirm Dismiss"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
