import React, { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Calendar,
  MapPin,
  Clock,
  AlertCircle,
  Users,
  Target,
  FileText,
  ChevronDown,
  X,
  CalendarDays,
  Sparkles,
  Loader2,
  LayoutGrid,
  CheckCircle2,
} from "lucide-react";
import {
  getClientActions,
  localDay,
  visitOfAction,
  actionRowKey,
  ClientActionRow,
  ActionBadge,
  Goal,
  ClientActionsResponse,
  getDeskStaff,
  logClientAction,
  undoClientAction,
  skipClientAction,
  undoSkipClientAction,
  ActionEntry,
  SkipActionKind,
  SkipEntry,
  DeskStaffMember,
  isRowCompleted,
} from "../../service/clientActions";
import { getUserInfo } from "../../utils/user";
import {
  checkFollowUp,
  uncheckFollowUp,
  StudioLocation,
  FollowUp,
} from "../../service/home";
import { renderSuccessToast, renderErrorToast } from "../../utils/toast";
import { ClientGoalModal } from "./ClientGoalModal";
import { KpiSummaryCard } from "./KpiSummaryCard";
import { FollowUpNoteModal } from "./FollowUpNoteModal";
import { ClientArrivalTimeline } from "./ClientArrivalTimeline";
import { ClientActionGridCard } from "./ClientArrivalCard";
import { ClientActionsPagination } from "./ClientActionsPagination";

interface ClientActionsTabProps {
  locations?: StudioLocation[];
  initialLocationId?: string;
}

type BadgeFilterType =
  | "all"
  | "first_visit"
  | "intake_form_missing"
  | "maps_due"
  | "future_bookings_below_target"
  | "goal_missing"
  | "goal_update_due"
  | "goal_template"
  | "with_goals"
  | "goal_all"
  | "no_actions";

export const ClientActionsTab: React.FC<ClientActionsTabProps> = ({
  locations = [],
  initialLocationId = "",
}) => {
  const queryClient = useQueryClient();

  // Date and filter states
  const todayStr = useMemo(() => localDay(), []);
  const tomorrowStr = useMemo(
    () => localDay(new Date(Date.now() + 86400000)),
    []
  );

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [selectedLocation, setSelectedLocation] =
    useState<string>(initialLocationId);
  const [search, setSearch] = useState<string>("");
  const [badgeFilter, setBadgeFilter] = useState<BadgeFilterType>("all");
  const [viewMode, setViewMode] = useState<"timeline" | "cards">("timeline");

  const [undoingEntryId, setUndoingEntryId] = useState<number | null>(null);
  const [undoingSkipId, setUndoingSkipId] = useState<number | null>(null);

  // Modals state
  const [goalModalState, setGoalModalState] = useState<{
    isOpen: boolean;
    clubreadyUserId: string | null;
    clientName: string | null;
    locationId?: string;
    goal: Goal | null;
    row?: ClientActionRow | null;
  }>({
    isOpen: false,
    clubreadyUserId: null,
    clientName: null,
    goal: null,
    row: null,
  });

  const [noteModalVisit, setNoteModalVisit] = useState<{
    row: ClientActionRow;
    noteText: string;
  } | null>(null);

  // Loading and clipboard states
  const [togglingRowKey, setTogglingRowKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Desk Staff Query
  const { data: deskStaffResponse } = useQuery({
    queryKey: ["frontdesk-staff"],
    queryFn: () => getDeskStaff(),
    staleTime: 5 * 60 * 1000,
  });

  const deskStaffList = deskStaffResponse?.data?.staff || [];
  const defaultStaffId = deskStaffResponse?.data?.default_staff_id;

  // Resolve logged-in staff member from staff list:
  // 1. If default_staff_id is provided by API, match by id.
  // 2. If default_staff_id is null/not found, match by logged-in user's email against staff.email or staff.name
  const currentStaff = useMemo<DeskStaffMember | null>(() => {
    const userInfo = getUserInfo();
    const loggedInEmail = userInfo?.email?.toLowerCase().trim() || "";
    const loggedInUsername = userInfo?.username?.toLowerCase().trim() || "";

    if (defaultStaffId !== null && defaultStaffId !== undefined) {
      const found = deskStaffList.find((s) => s.id === defaultStaffId);
      if (found) return found;
    }

    if (loggedInEmail || loggedInUsername) {
      const found = deskStaffList.find((s) => {
        const sEmail = s.email?.toLowerCase().trim();
        const sName = s.name?.toLowerCase().trim();
        return (
          (loggedInEmail && (sEmail === loggedInEmail || sName === loggedInEmail)) ||
          (loggedInUsername && (sEmail === loggedInUsername || sName === loggedInUsername))
        );
      });
      if (found) return found;
    }

    return null;
  }, [deskStaffList, defaultStaffId]);

  const activeStaffId = currentStaff?.id ?? defaultStaffId ?? null;

  // Main Data Query
  const {
    data: clientActionsResponse,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      "frontdesk-client-actions",
      selectedDate,
      selectedLocation || undefined,
    ],
    queryFn: () =>
      getClientActions(selectedDate, selectedLocation || undefined),

    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: true,
    retry: (failureCount, err: any) => {
      if (err?.response?.status === 403) return false;
      return failureCount < 2;
    },
  });

  const actionsErrorMessage =
    (error as any)?.response?.data?.message ||
    (error as any)?.response?.data?.error ||
    "";
  const isLocationsRemovedLockout =
    (error as any)?.response?.status === 403 &&
    actionsErrorMessage.toLowerCase().includes("none of your locations");
  const isStaleLocationError =
    (error as any)?.response?.status === 403 &&
    actionsErrorMessage.toLowerCase().includes("location is not one of your locations");

  useEffect(() => {
    if (isStaleLocationError && selectedLocation) {
      setSelectedLocation("");
      renderErrorToast("Your location access has changed. Updating view...");
    }
  }, [isStaleLocationError, selectedLocation]);

  const actionsData = clientActionsResponse?.data;
  const windowData = actionsData?.window;
  const summary = actionsData?.summary;
  const bookings = useMemo(() => actionsData?.bookings || [], [actionsData]);

  // Minimum allowed date based on backend window.today or local today
  const minAllowedDate = windowData?.today || todayStr;

  // Search and Filter logic
  const filteredBookings = useMemo(() => {
    let result = bookings;

    if (badgeFilter !== "all") {
      if (badgeFilter === "first_visit") {
        result = result.filter((b) => b.first_visit === true);
      } else if (badgeFilter === "goal_all") {
        result = result.filter(
          (b) =>
            b.badges.includes("goal_missing") ||
            b.badges.includes("goal_update_due")
        );
      } else if (badgeFilter === "with_goals") {
        result = result.filter(
          (b) => b.goal?.on_file === true || Boolean(b.goal?.goal)
        );
      } else if (badgeFilter === "no_actions") {
        result = result.filter(isRowCompleted);
      } else {
        result = result.filter((b) =>
          b.badges.includes(badgeFilter as ActionBadge)
        );
      }
    }

    if (search.trim()) {
      const q = search.toLowerCase().trim();
      result = result.filter((b) => {
        const name = (b.client_name || "").toLowerCase();
        const flex = (b.booking_with || "").toLowerCase();
        const detail = (b.booking_detail || "").toLowerCase();
        const crId = (b.clubready_user_id || "").toLowerCase();
        const bkId = (b.booking_id || "").toLowerCase();
        return (
          name.includes(q) ||
          flex.includes(q) ||
          detail.includes(q) ||
          crId.includes(q) ||
          bkId.includes(q)
        );
      });
    }

    return result;
  }, [bookings, badgeFilter, search]);

  const allClearCount = useMemo(
    () => bookings.filter(isRowCompleted).length,
    [bookings]
  );

  const isGoalFilterActive =
    badgeFilter === "goal_all" ||
    badgeFilter === "goal_missing" ||
    badgeFilter === "goal_update_due" ||
    badgeFilter === "goal_template" ||
    badgeFilter === "with_goals";

  const hasGoalSubFilters =
    Boolean(summary) &&
    ((summary?.goal_missing || 0) > 0 ||
      (summary?.goal_update_due || 0) > 0 ||
      bookings.some((b) => b.goal?.on_file === true || Boolean(b.goal?.goal)));



  // Action Cards Pagination state
  const [cardsPage, setCardsPage] = useState<number>(1);
  const [cardsPageSize, setCardsPageSize] = useState<number>(12); // 12 cards per page (3 cols x 4 rows)

  // Total pages and paginated slice for cards grid
  const totalCardsPages =
    cardsPageSize === 0
      ? 1
      : Math.max(1, Math.ceil(filteredBookings.length / (cardsPageSize || 1)));

  const validCardsPage = Math.min(Math.max(1, cardsPage), totalCardsPages);

  const paginatedCards = useMemo(() => {
    if (cardsPageSize === 0 || cardsPageSize >= filteredBookings.length) {
      return filteredBookings;
    }
    const start = (validCardsPage - 1) * cardsPageSize;
    return filteredBookings.slice(start, start + cardsPageSize);
  }, [filteredBookings, validCardsPage, cardsPageSize]);

  const handleBadgeFilterChange = (filter: BadgeFilterType) => {
    setBadgeFilter(filter);
    setCardsPage(1);
  };

  const handleCopyId = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  // Follow-up Check/Uncheck Mutation with Instant Optimistic UI Updates
  const toggleFollowUpMutation = useMutation({
    mutationFn: async ({
      row,
      note,
      uncheck,
    }: {
      row: ClientActionRow;
      note?: string;
      uncheck?: boolean;
    }) => {
      const visit = visitOfAction(row);
      if (!visit)
        throw new Error("Missing first-visit information to follow up");
      if (uncheck) {
        return uncheckFollowUp(visit, activeStaffId || undefined);
      }
      return checkFollowUp(visit, note, activeStaffId || undefined);
    },
    onMutate: async ({ row, note, uncheck }) => {
      const actionsQueryKey = [
        "frontdesk-client-actions",
        selectedDate,
        selectedLocation || undefined,
      ];
      await queryClient.cancelQueries({ queryKey: actionsQueryKey });
      const previousData =
        queryClient.getQueryData<ClientActionsResponse>(actionsQueryKey);

      const staffMember =
        deskStaffList.find((s) => s.id === activeStaffId) || currentStaff;
      const userInfo = getUserInfo();
      const staffMemberName =
        staffMember?.name ||
        staffMember?.email ||
        userInfo?.name ||
        userInfo?.email ||
        "Front Desk";

      const tempIntakeEntry: ActionEntry = {
        id: Date.now(),
        action: "intake_form",
        booking_date: selectedDate,
        booking_id: row.booking_id || null,
        location_name: row.location_name || null,
        store_id: row.intake?.location_id || null,
        booked_count: null,
        client_goal_id: null,
        note: note !== undefined ? note : row.intake?.follow_up?.note || null,
        done_by: 0,
        done_by_name: staffMemberName,
        staff_id: activeStaffId || null,
        staff_name: staffMember ? (staffMember.name || staffMember.email || null) : staffMemberName,
        done_at: new Date().toISOString(),
        undone_at: null,
        undone_by: null,
        undone_by_name: null,
        undone_staff_id: null,
        undone_staff_name: null,
        check: {
          status: "pending",
          reason: "text_not_recorded",
          evidence: {
            form_received: false,
            submitted_at: null,
          },
        },
      };

      const updateBookingList = (bookings: ClientActionRow[]) => {
        return bookings.map((b) => {
          const isSameRow =
            (row.booking_id != null && b.booking_id != null && String(b.booking_id) === String(row.booking_id)) ||
            (row.clubready_user_id != null && b.clubready_user_id != null && String(b.clubready_user_id) === String(row.clubready_user_id));

          if (!isSameRow) return b;

          const newFollowUp: FollowUp | null = uncheck
            ? null
            : {
              checked: true,
              checked_at: new Date().toISOString(),
              checked_by: null,
              checked_by_name: staffMemberName,
              note:
                note !== undefined
                  ? note
                  : b.intake?.follow_up?.note || null,
            };

          const remainingActions = (b.actions_taken || []).filter(
            (a) => a.action !== "intake_form"
          );
          const newActionsTaken = uncheck
            ? remainingActions
            : [tempIntakeEntry, ...remainingActions];

          let hasIntakeItem = false;
          let updatedMustGet = b.must_get ? [...b.must_get] : [];
          updatedMustGet = updatedMustGet.map((item) => {
            if (item.action === "intake_form") {
              hasIntakeItem = true;
              return {
                ...item,
                badges: uncheck ? ["intake_form_missing"] : [],
                done: !uncheck,
                can_undo: !uncheck,
                entry: uncheck ? null : tempIntakeEntry,
              };
            }
            return item;
          });

          if (!hasIntakeItem) {
            updatedMustGet.unshift({
              action: "intake_form",
              badges: uncheck ? (["intake_form_missing"] as ActionBadge[]) : ([] as ActionBadge[]),
              done: !uncheck,
              can_undo: !uncheck,
              entry: uncheck ? null : tempIntakeEntry,
            });
          }

          const updatedBadges: ActionBadge[] = uncheck
            ? (b.badges.includes("intake_form_missing")
                ? b.badges
                : ["intake_form_missing" as ActionBadge, ...b.badges])
            : b.badges.filter((badge) => badge !== "intake_form_missing");

          return {
            ...b,
            badges: updatedBadges,
            intake: b.intake ? { ...b.intake, follow_up: newFollowUp } : null,
            actions_taken: newActionsTaken,
            must_get: updatedMustGet,
          };
        });
      };

      if (previousData) {
        const updatedBookings = updateBookingList(previousData.data.bookings);

        const summary = { ...previousData.data.summary };
        summary.intake_followed_up = Math.max(
          0,
          (summary.intake_followed_up || 0) + (uncheck ? -1 : 1)
        );
        summary.intake_form_missing = Math.max(
          0,
          (summary.intake_form_missing || 0) + (uncheck ? 1 : -1)
        );
        if (summary.actions_taken) {
          summary.actions_taken = {
            ...summary.actions_taken,
            intake_form: Math.max(
              0,
              (summary.actions_taken.intake_form || 0) + (uncheck ? -1 : 1)
            ),
          };
        }

        queryClient.setQueryData<ClientActionsResponse>(actionsQueryKey, {
          ...previousData,
          data: {
            ...previousData.data,
            bookings: updatedBookings,
            summary,
          },
        });

        queryClient.setQueriesData<ClientActionsResponse>(
          { queryKey: ["frontdesk-client-actions", selectedDate] },
          (old) => {
            if (!old) return old;
            return {
              ...old,
              data: {
                ...old.data,
                bookings: updateBookingList(old.data.bookings),
                summary,
              },
            };
          }
        );

        // Keep local drawer state in sync if modal is open for this row
        if (
          noteModalVisit &&
          String(noteModalVisit.row.clubready_user_id) === String(row.clubready_user_id)
        ) {
          const updatedRow = updatedBookings.find(
            (b) => String(b.clubready_user_id) === String(row.clubready_user_id)
          );
          if (updatedRow) {
            setNoteModalVisit((prev) =>
              prev ? { ...prev, row: updatedRow } : null
            );
          }
        }
      }

      return { previousData, actionsQueryKey };
    },
    onSuccess: (_data, variables) => {
      if (variables.uncheck) {
        renderSuccessToast(
          variables.row.client_name
            ? `Follow-up removed for ${variables.row.client_name}`
            : "Follow-up removed successfully"
        );
      } else if (variables.note !== undefined) {
        renderSuccessToast("Follow-up note saved successfully");
      } else {
        renderSuccessToast(
          variables.row.client_name
            ? `Follow-up completed for ${variables.row.client_name}`
            : "Follow-up completed successfully"
        );
      }
      setNoteModalVisit(null);
    },
    onError: (err: any, _variables, context) => {
      if (context?.previousData && context?.actionsQueryKey) {
        queryClient.setQueryData(
          context.actionsQueryKey,
          context.previousData
        );
      }
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        "Failed to update follow-up status.";
      renderErrorToast(msg);
    },
    onSettled: () => {
      setTogglingRowKey(null);
      queryClient.invalidateQueries({
        queryKey: ["frontdesk-client-actions"],
      });
      queryClient.invalidateQueries({ queryKey: ["frontdesk-home"] });
    },
  });

  const handleToggleRowFollowUp = (row: ClientActionRow) => {
    if (!row.intake || !row.clubready_user_id) return;
    const mustGetItem = row.must_get?.find((m) => m.action === "intake_form");
    const isChecked = mustGetItem ? Boolean(mustGetItem.done) : Boolean(row.intake.follow_up?.checked);
    const key = row.clubready_user_id || row.booking_id || actionRowKey(row, 0);
    setTogglingRowKey(key);

    toggleFollowUpMutation.mutate({ row, uncheck: isChecked });
  };

  // 1-Click Action Logging Mutation (MAPS, Book Next)
  const logActionMutation = useMutation({
    mutationFn: async ({
      row,
      action,
      bookedCount,
      note,
    }: {
      row: ClientActionRow;
      action: "maps" | "book_next";
      bookedCount?: number;
      note?: string;
    }) => {
      return logClientAction(row, selectedDate, action, {
        booked_count: bookedCount,
        note,
        staff_id: activeStaffId || undefined,
      });
    },
    onMutate: async ({ row, action, bookedCount, note }) => {
      const actionsQueryKey = [
        "frontdesk-client-actions",
        selectedDate,
        selectedLocation || undefined,
      ];
      await queryClient.cancelQueries({ queryKey: actionsQueryKey });
      const previousData =
        queryClient.getQueryData<ClientActionsResponse>(actionsQueryKey);

      if (previousData) {
        const staffMember =
          deskStaffList.find((s) => s.id === activeStaffId) || currentStaff;
        const userInfo = getUserInfo();
        const staffMemberName =
          staffMember?.name ||
          staffMember?.email ||
          userInfo?.name ||
          userInfo?.email ||
          "Front Desk";

        const tempEntry: ActionEntry = {
          id: Date.now(),
          action,
          booking_date: selectedDate,
          booking_id: row.booking_id || null,
          location_name: row.location_name || null,
          store_id: row.intake?.location_id || null,
          booked_count: action === "book_next" ? (bookedCount ?? 1) : null,
          client_goal_id: null,
          note: note || null,
          done_by: 0,
          done_by_name: staffMemberName,
          staff_id: activeStaffId || null,
          staff_name: staffMember ? (staffMember.name || staffMember.email || null) : staffMemberName,
          done_at: new Date().toISOString(),
          undone_at: null,
          undone_by: null,
          undone_by_name: null,
          undone_staff_id: null,
          undone_staff_name: null,
          check: {
            status: "pending",
            reason: "logged_optimistically",
            evidence: null,
          },
        };

        const updatedBookings = previousData.data.bookings.map((b) => {
          const isSameRow =
            (row.booking_id && b.booking_id === row.booking_id) ||
            (row.clubready_user_id && b.clubready_user_id === row.clubready_user_id);

          if (!isSameRow) return b;

          const updatedBadges = b.badges.filter((badge) => {
            if (action === "maps" && badge === "maps_due") return false;
            if (action === "book_next" && badge === "future_bookings_below_target") return false;
            return true;
          });

          return {
            ...b,
            badges: updatedBadges,
            actions_taken: [tempEntry, ...(b.actions_taken || [])],
            must_get: b.must_get?.map((item) => {
              if (item.action === action) {
                return {
                  ...item,
                  done: true,
                  entry: tempEntry,
                  can_undo: true,
                };
              }
              return item;
            }),
            ...(action === "maps"
              ? {
                maps: {
                  ...b.maps,
                  due: false,
                  days_since_reading: 0,
                  last_reading: "Completed today",
                  reading_date: selectedDate,
                },
              }
              : {}),
            ...(action === "book_next"
              ? {
                future_bookings: {
                  ...b.future_bookings,
                  count: (b.future_bookings?.count ?? 0) + (bookedCount ?? 1),
                },
              }
              : {}),
          };
        });

        const summary = { ...previousData.data.summary };
        if (action === "maps" && summary.maps_due) {
          summary.maps_due = Math.max(0, summary.maps_due - 1);
        }
        if (action === "book_next" && summary.future_bookings_below_target) {
          summary.future_bookings_below_target = Math.max(
            0,
            summary.future_bookings_below_target - 1
          );
        }
        if (summary.actions_taken) {
          summary.actions_taken = {
            ...summary.actions_taken,
            [action]: (summary.actions_taken[action] || 0) + 1,
          };
        }

        queryClient.setQueryData<ClientActionsResponse>(actionsQueryKey, {
          ...previousData,
          data: {
            ...previousData.data,
            bookings: updatedBookings,
            summary,
          },
        });
      }

      return { previousData, actionsQueryKey };
    },
    onSuccess: (res, vars) => {
      const actName =
        vars.action === "maps" ? "MAPS assessment" : "Book Next";
      if (res?.data?.created === false) {
        renderSuccessToast(`${actName} was already logged for today`);
      } else {
        renderSuccessToast(
          `Logged ${actName} for ${vars.row.client_name || "client"}`
        );
      }
    },
    onError: (err: any, _vars, context) => {
      if (context?.previousData && context?.actionsQueryKey) {
        queryClient.setQueryData(context.actionsQueryKey, context.previousData);
      }
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        "Failed to log action.";
      renderErrorToast(msg);
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: ["frontdesk-client-actions"],
      });
    },
  });

  // Undo Action Mutation
  const undoActionMutation = useMutation({
    mutationFn: async ({ entryId }: { entryId: number }) => {
      setUndoingEntryId(entryId);
      return undoClientAction(entryId, activeStaffId || undefined);
    },
    onMutate: async ({ entryId }) => {
      const actionsQueryKey = [
        "frontdesk-client-actions",
        selectedDate,
        selectedLocation || undefined,
      ];
      await queryClient.cancelQueries({ queryKey: actionsQueryKey });
      const previousData =
        queryClient.getQueryData<ClientActionsResponse>(actionsQueryKey);

      if (previousData) {
        // Identify which entry and action is being undone
        let undoneAction: string | null = null;
        let undoneClientId: string | null = null;
        for (const booking of previousData.data.bookings) {
          const matchedEntry =
            booking.actions_taken?.find((a) => String(a.id) === String(entryId)) ||
            booking.must_get?.find((m) => m.entry && String(m.entry.id) === String(entryId))?.entry;
          if (matchedEntry) {
            undoneAction = matchedEntry.action;
            undoneClientId = booking.clubready_user_id ? String(booking.clubready_user_id) : null;
            break;
          }
        }

        const isIntakeAction = undoneAction === "intake_form";

        const updateBookingList = (bookings: ClientActionRow[]) => {
          return bookings.map((b) => {
            const bClientId = b.clubready_user_id ? String(b.clubready_user_id) : null;
            const isTargetClient =
              (undoneClientId && bClientId === undoneClientId) ||
              b.actions_taken?.some((a) => String(a.id) === String(entryId)) ||
              b.must_get?.some((m) => m.entry && String(m.entry.id) === String(entryId));

            const remainingActions = (b.actions_taken || []).filter(
              (a) => String(a.id) !== String(entryId) && !(isTargetClient && isIntakeAction && a.action === "intake_form")
            );

            let hasIntakeItem = false;
            let updatedMustGet = b.must_get ? [...b.must_get] : [];
            updatedMustGet = updatedMustGet.map((item) => {
              if (
                (item.entry && String(item.entry.id) === String(entryId)) ||
                (isTargetClient && isIntakeAction && item.action === "intake_form")
              ) {
                hasIntakeItem = true;
                return {
                  ...item,
                  badges: item.badges.includes("intake_form_missing")
                    ? item.badges
                    : ["intake_form_missing", ...item.badges],
                  done: false,
                  entry: null,
                  can_undo: false,
                };
              }
              return item;
            });

            if (isTargetClient && isIntakeAction && !hasIntakeItem) {
              updatedMustGet.unshift({
                action: "intake_form",
                badges: ["intake_form_missing" as ActionBadge],
                done: false,
                entry: null,
                can_undo: false,
              });
            }

            const updatedBadges: ActionBadge[] = isTargetClient && isIntakeAction
              ? (b.badges.includes("intake_form_missing")
                  ? b.badges
                  : ["intake_form_missing" as ActionBadge, ...b.badges])
              : b.badges;

            return {
              ...b,
              badges: updatedBadges,
              actions_taken: remainingActions,
              must_get: updatedMustGet,
              ...(isTargetClient && isIntakeAction && b.intake
                ? {
                    intake: {
                      ...b.intake,
                      follow_up: null,
                    },
                  }
                : {}),
            };
          });
        };

        const updatedBookings = updateBookingList(previousData.data.bookings);

        const summary = { ...previousData.data.summary };
        if (isIntakeAction) {
          summary.intake_followed_up = Math.max(0, (summary.intake_followed_up || 1) - 1);
          summary.intake_form_missing = (summary.intake_form_missing || 0) + 1;
        }
        if (undoneAction && summary.actions_taken && (summary.actions_taken as any)[undoneAction]) {
          summary.actions_taken = {
            ...summary.actions_taken,
            [undoneAction]: Math.max(0, ((summary.actions_taken as any)[undoneAction] || 1) - 1),
          };
        }

        queryClient.setQueryData<ClientActionsResponse>(actionsQueryKey, {
          ...previousData,
          data: {
            ...previousData.data,
            bookings: updatedBookings,
            summary,
          },
        });

        queryClient.setQueriesData<ClientActionsResponse>(
          { queryKey: ["frontdesk-client-actions", selectedDate] },
          (old) => {
            if (!old) return old;
            return {
              ...old,
              data: {
                ...old.data,
                bookings: updateBookingList(old.data.bookings),
                summary,
              },
            };
          }
        );
      }

      return { previousData, actionsQueryKey };
    },
    onSuccess: () => {
      renderSuccessToast("Action log withdrawn successfully");
    },
    onError: (err: any, _vars, context) => {
      if (context?.previousData && context?.actionsQueryKey) {
        queryClient.setQueryData(context.actionsQueryKey, context.previousData);
      }
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        "Failed to withdraw action log.";
      renderErrorToast(msg);
    },
    onSettled: () => {
      setUndoingEntryId(null);
      queryClient.invalidateQueries({
        queryKey: ["frontdesk-client-actions"],
      });
    },
  });

  const skipActionMutation = useMutation({
    mutationFn: ({
      row,
      action,
      reason,
      note,
    }: {
      row: ClientActionRow;
      action: SkipActionKind;
      reason: string;
      note?: string;
    }) => {
      return skipClientAction(row, selectedDate, action, reason, {
        note,
        staff_id: activeStaffId || undefined,
      });
    },
    onMutate: async ({ row, action, reason, note }) => {
      const actionsQueryKey = [
        "frontdesk-client-actions",
        selectedDate,
        selectedLocation || undefined,
      ];
      await queryClient.cancelQueries({ queryKey: actionsQueryKey });
      const previousData =
        queryClient.getQueryData<ClientActionsResponse>(actionsQueryKey);

      const staffMember =
        deskStaffList.find((s) => s.id === activeStaffId) || currentStaff;
      const userInfo = getUserInfo();
      const staffMemberName =
        staffMember?.name ||
        staffMember?.email ||
        userInfo?.name ||
        userInfo?.email ||
        "Front Desk";

      const reasonLabel =
        windowData?.skip_reasons?.[action]?.find(
          (r) => r.reason === reason
        )?.label || reason;

      const tempSkip: SkipEntry = {
        id: Date.now(),
        action,
        reason,
        reason_label: reasonLabel,
        note: note || null,
        booking_date: selectedDate,
        booking_id: row.booking_id || null,
        location_name: row.location_name || null,
        store_id: null,
        client_goal_id: null,
        done_by: 0,
        done_by_name: staffMemberName,
        staff_id: activeStaffId || null,
        staff_name: staffMember
          ? staffMember.name || staffMember.email || null
          : staffMemberName,
        done_at: new Date().toISOString(),
        undone_at: null,
        undone_by: null,
        undone_by_name: null,
        undone_staff_id: null,
        undone_staff_name: null,
      };

      if (previousData?.data) {
        const updatedBookings = previousData.data.bookings.map((b) => {
          const isSameClient =
            row.clubready_user_id != null &&
            b.clubready_user_id != null &&
            String(b.clubready_user_id) === String(row.clubready_user_id);
          const isSameRow =
            isSameClient ||
            (row.booking_id != null &&
              b.booking_id != null &&
              String(b.booking_id) === String(row.booking_id));
          if (!isSameRow) return b;

          return {
            ...b,
            skips: [tempSkip, ...(b.skips || [])],
            must_get: b.must_get?.map((item) =>
              item.action === action
                ? { ...item, skipped: tempSkip, can_skip: false }
                : item
            ),
          };
        });

        queryClient.setQueryData<ClientActionsResponse>(actionsQueryKey, {
          ...previousData,
          data: {
            ...previousData.data,
            bookings: updatedBookings,
          },
        });
      }

      return { previousData, actionsQueryKey };
    },
    onSuccess: (res) => {
      if (res.data?.created) {
        renderSuccessToast(
          `Marked not done: ${res.data.skip.reason_label}`
        );
      } else {
        renderSuccessToast("Already marked not done for today.");
      }
    },
    onError: (err: any, _vars, context) => {
      if (context?.previousData && context?.actionsQueryKey) {
        queryClient.setQueryData(context.actionsQueryKey, context.previousData);
      }
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        "Failed to record reason.";
      renderErrorToast(msg);
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: ["frontdesk-client-actions"],
      });
    },
  });

  const undoSkipMutation = useMutation({
    mutationFn: ({ skipId }: { skipId: number }) => {
      setUndoingSkipId(skipId);
      return undoSkipClientAction(skipId, activeStaffId || undefined);
    },
    onMutate: async ({ skipId }) => {
      const actionsQueryKey = [
        "frontdesk-client-actions",
        selectedDate,
        selectedLocation || undefined,
      ];
      await queryClient.cancelQueries({ queryKey: actionsQueryKey });
      const previousData =
        queryClient.getQueryData<ClientActionsResponse>(actionsQueryKey);

      if (previousData?.data) {
        const updatedBookings = previousData.data.bookings.map((b) => {
          const hasSkip =
            b.skips?.some((s) => String(s.id) === String(skipId)) ||
            b.must_get?.some(
              (m) => m.skipped && String(m.skipped.id) === String(skipId)
            );
          if (!hasSkip) return b;

          return {
            ...b,
            skips: (b.skips || []).filter(
              (s) => String(s.id) !== String(skipId)
            ),
            must_get: b.must_get?.map((item) =>
              item.skipped && String(item.skipped.id) === String(skipId)
                ? {
                    ...item,
                    skipped: null,
                    can_skip: item.action !== "intake_form",
                  }
                : item
            ),
          };
        });

        queryClient.setQueryData<ClientActionsResponse>(actionsQueryKey, {
          ...previousData,
          data: {
            ...previousData.data,
            bookings: updatedBookings,
          },
        });
      }

      return { previousData, actionsQueryKey };
    },
    onSuccess: (res) => {
      if (res.data?.undone) {
        renderSuccessToast("Not-completed reason withdrawn.");
      }
    },
    onError: (err: any, _vars, context) => {
      if (context?.previousData && context?.actionsQueryKey) {
        queryClient.setQueryData(context.actionsQueryKey, context.previousData);
      }
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        "Failed to withdraw reason.";
      renderErrorToast(msg);
    },
    onSettled: () => {
      setUndoingSkipId(null);
      queryClient.invalidateQueries({
        queryKey: ["frontdesk-client-actions"],
      });
    },
  });

  const handleLogMaps = (row: ClientActionRow) => {
    logActionMutation.mutate({ row, action: "maps" });
  };

  const handleLogBookNext = (row: ClientActionRow, count?: number) => {
    logActionMutation.mutate({
      row,
      action: "book_next",
      bookedCount: count,
    });
  };

  const handleSkipAction = (
    row: ClientActionRow,
    action: SkipActionKind,
    reason: string,
    note?: string
  ) => {
    skipActionMutation.mutate({ row, action, reason, note });
  };

  const isFetchingClientActions =
    isFetching ||
    toggleFollowUpMutation.isPending ||
    logActionMutation.isPending ||
    undoActionMutation.isPending ||
    skipActionMutation.isPending ||
    undoSkipMutation.isPending;

  const handleUndoAction = (entry: ActionEntry) => {
    if (isFetchingClientActions) return;
    undoActionMutation.mutate({ entryId: entry.id });
  };

  const handleUndoSkip = (skip: SkipEntry) => {
    if (isFetchingClientActions) return;
    undoSkipMutation.mutate({ skipId: skip.id });
  };

  const formatUtcDateTime = (stamp?: string | null) => {
    if (!stamp) return "";
    try {
      const d = new Date(stamp.endsWith("Z") ? stamp : stamp + "Z");
      return d.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return stamp;
    }
  };

  const handleOpenGoalModal = (row: ClientActionRow) => {
    setGoalModalState({
      isOpen: true,
      clubreadyUserId: row.clubready_user_id,
      clientName: row.client_name,
      locationId: row.intake?.location_id,
      goal: row.goal,
      row,
    });
  };

  return (
    <div className="space-y-6">
      {/* Filters Bar: Date, Location, Staff, and Search */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-neutral-tertiary shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Date Selector */}
          <div className="md:col-span-5 flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 bg-neutral-quaternary rounded-xl border border-neutral-tertiary">
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(todayStr);
                  setCardsPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${selectedDate === todayStr
                  ? "bg-white text-primary-base shadow-2xs"
                  : "text-grey-5 hover:text-dark-1"
                  }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(tomorrowStr);
                  setCardsPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${selectedDate === tomorrowStr
                  ? "bg-white text-primary-base shadow-2xs"
                  : "text-grey-5 hover:text-dark-1"
                  }`}
              >
                Tomorrow
              </button>
            </div>

            <div className="relative flex-1 min-w-[130px]">
              <Calendar className="w-3.5 h-3.5 text-grey-5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                min={minAllowedDate}
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedDate(e.target.value);
                    setCardsPage(1);
                  }
                }}
                className="w-full pl-8 pr-3 py-2 bg-neutral-quaternary border border-neutral-tertiary rounded-xl text-xs font-bold text-dark-1 focus:outline-none focus:border-primary-base focus:ring-2 focus:ring-primary-base/20 transition-all cursor-pointer"
              />
            </div>
          </div>

          {/* Location Selector */}
          <div className="md:col-span-3">
            <div className="relative">
              <MapPin className="w-3.5 h-3.5 text-grey-5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={selectedLocation}
                onChange={(e) => {
                  setSelectedLocation(e.target.value);
                  setCardsPage(1);
                }}
                className="w-full pl-8 pr-8 py-2 bg-neutral-quaternary border border-neutral-tertiary rounded-xl text-xs font-bold text-dark-1 focus:outline-none focus:border-primary-base focus:ring-2 focus:ring-primary-base/20 appearance-none transition-all cursor-pointer truncate"
              >
                <option value="">All Studio Locations</option>
                {locations.map((loc) => (
                  <option key={loc.location_id} value={loc.location_id}>
                    {loc.location_name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-grey-5 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Search bar */}
          <div className="md:col-span-4">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-grey-5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search client, flexologist, session, ID..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCardsPage(1);
                }}
                className="w-full pl-8 pr-8 py-2 bg-neutral-quaternary border border-neutral-tertiary rounded-xl text-xs font-semibold text-dark-1 placeholder:text-grey-2 focus:outline-none focus:border-primary-base focus:ring-2 focus:ring-primary-base/20 transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setCardsPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-grey-5 hover:text-dark-1 p-0.5 rounded cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* KPI Interactive Metrics Cards - 6 cards in a single compact row on desktop */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
          <KpiSummaryCard
            title="Bookings"
            count={summary.bookings}
            subText={`(${summary.clients} clients)`}
            icon={Users}
            tone="default"
            isActive={badgeFilter === "all"}
            onClick={() => handleBadgeFilterChange("all")}
          />

          <KpiSummaryCard
            title="First Visits"
            count={summary.first_visits}
            subText={
              summary.handoff_brief_enabled !== false && summary.handoff_briefs_ready
                ? `(${summary.handoff_briefs_ready} brief${summary.handoff_briefs_ready === 1 ? "" : "s"} ready)`
                : undefined
            }
            icon={Sparkles}
            tone="primary"
            isActive={badgeFilter === "first_visit"}
            onClick={() => handleBadgeFilterChange("first_visit")}
          />

          <KpiSummaryCard
            title="Intake Missing"
            count={summary.intake_form_missing}
            subText={`(${summary.intake_followed_up} reminded)`}
            icon={FileText}
            tone="rose"
            isActive={badgeFilter === "intake_form_missing"}
            onClick={() => handleBadgeFilterChange("intake_form_missing")}
          />

          <KpiSummaryCard
            title="MAPS Due"
            count={summary.maps_due}
            icon={Target}
            tone="slate"
            isActive={badgeFilter === "maps_due"}
            onClick={() => handleBadgeFilterChange("maps_due")}
          />

          <KpiSummaryCard
            title="Book Ahead"
            count={summary.future_bookings_below_target}
            icon={CalendarDays}
            tone="indigo"
            isActive={badgeFilter === "future_bookings_below_target"}
            onClick={() => handleBadgeFilterChange("future_bookings_below_target")}
          />

          <KpiSummaryCard
            title="Goals Action"
            count={
              summary.goal_missing +
              (summary.goal_update_due || 0)
            }
            subText={`(${summary.goal_missing} miss / ${summary.goal_update_due || 0} due)`}
            icon={Sparkles}
            tone="purple"
            isActive={isGoalFilterActive}
            onClick={() => handleBadgeFilterChange("goal_all")}
          />
        </div>
      )}

      {/* Dynamic Goal Sub-filters: pops open when Goals Action is selected */}
      {isGoalFilterActive && summary && hasGoalSubFilters && (
        <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-purple-50/80 border border-purple-200/90 shadow-2xs animate-in fade-in duration-200">
          <span className="text-[11px] font-black uppercase tracking-wider text-purple-900 ml-1 flex items-center gap-1.5 shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-purple-600" />
            <span>Goal Filters:</span>
          </span>

          <button
            type="button"
            onClick={() => handleBadgeFilterChange("with_goals")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${badgeFilter === "with_goals"
              ? "bg-purple-700 text-white shadow-2xs font-extrabold"
              : "bg-white text-purple-900 border border-purple-200 hover:bg-purple-100/60"
              }`}
          >
            With Goals
          </button>

          {summary.goal_missing > 0 && (
            <button
              type="button"
              onClick={() => handleBadgeFilterChange("goal_missing")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${badgeFilter === "goal_missing"
                ? "bg-purple-700 text-white shadow-2xs font-extrabold"
                : "bg-white text-purple-900 border border-purple-200 hover:bg-purple-100/60"
                }`}
            >
              Goal Missing
            </button>
          )}

          {Boolean((summary.goal_update_due || 0) > 0) && (
            <button
              type="button"
              onClick={() => handleBadgeFilterChange("goal_update_due")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${badgeFilter === "goal_update_due"
                ? "bg-amber-600 text-white shadow-2xs font-extrabold"
                : "bg-white text-amber-900 border border-amber-200 hover:bg-amber-100/60"
                }`}
            >
              Goal Due (90d+)
            </button>
          )}

          {/* Template Goal filter commented out for now
          {Boolean((summary.goal_template || 0) > 0) && (
            <button
              type="button"
              onClick={() => handleBadgeFilterChange("goal_template")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${badgeFilter === "goal_template"
                  ? "bg-orange-600 text-white shadow-2xs font-extrabold"
                  : "bg-white text-orange-900 border border-orange-200 hover:bg-orange-100/60"
                }`}
            >
              Template Goal
            </button>
          )}
          */}
        </div>
      )}

      {/* View Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() =>
              handleBadgeFilterChange(
                badgeFilter === "no_actions" ? "all" : "no_actions"
              )
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${badgeFilter === "no_actions"
              ? "bg-emerald-600 text-white shadow-2xs font-extrabold"
              : "bg-emerald-50/80 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
              }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>No Actions Needed ({allClearCount})</span>
          </button>
        </div>

        {/* View Mode Toggle: Arrival Timeline vs Action Cards */}
        <div className="inline-flex p-1 bg-neutral-quaternary rounded-xl border border-neutral-tertiary">
          <button
            type="button"
            onClick={() => setViewMode("timeline")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${viewMode === "timeline"
              ? "bg-white text-primary-base shadow-2xs font-black"
              : "text-grey-5 hover:text-dark-1"
              }`}
            title="Arrival Timeline View"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Arrival Timeline</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("cards")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${viewMode === "cards"
              ? "bg-white text-primary-base shadow-2xs font-black"
              : "text-grey-5 hover:text-dark-1"
              }`}
            title="Action Cards Grid View"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Cards</span>
          </button>
        </div>
      </div>

      {/* Main Content: Chronological Arrival Timeline OR Action Cards Grid */}
      {isLocationsRemovedLockout ? (
        <div className="bg-white rounded-3xl border border-rose-200 shadow-xs p-12 text-center max-w-lg mx-auto space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center mx-auto shadow-xs">
            <AlertCircle className="w-8 h-8" />
          </div>
          <div>
            <h4 className="text-base font-black text-dark-1">
              Location Access Revoked
            </h4>
            <p className="text-xs text-rose-600 mt-2 font-semibold leading-relaxed">
              {actionsErrorMessage}
            </p>
            <p className="text-xs text-grey-5 mt-3 leading-relaxed">
              Every location you were assigned has been removed from this studio. Please contact your studio owner or manager to update your assigned locations in the admin dashboard.
            </p>
          </div>
        </div>
      ) : isError ? (
        <div className="bg-white rounded-3xl border border-neutral-tertiary shadow-xs p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-black text-dark-1">
            Failed to Load Client Actions
          </h4>
          <p className="text-xs text-grey-5 max-w-md mx-auto">
            {actionsErrorMessage ||
              "Unable to fetch client action bookings for this date."}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 bg-primary-base text-white text-xs font-black rounded-xl hover:bg-primary-base/90 transition-all cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : isLoading ? (
        <div className="bg-white rounded-3xl border border-neutral-tertiary shadow-xs p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary-base mx-auto" />
          <p className="text-xs font-bold text-grey-5">
            Loading today's client arrivals & critical actions...
          </p>
        </div>
      ) : viewMode === "timeline" ? (
        <ClientArrivalTimeline
          bookings={filteredBookings}
          selectedDate={selectedDate}
          todayStr={todayStr}
          onGoalClick={handleOpenGoalModal}
          onToggleFollowUp={handleToggleRowFollowUp}
          onOpenNoteDrawer={(r) =>
            setNoteModalVisit({
              row: r,
              noteText: r.intake?.follow_up?.note || "",
            })
          }
          onLogMaps={handleLogMaps}
          onLogBookNext={handleLogBookNext}
          onUndoAction={handleUndoAction}
          skipReasons={windowData?.skip_reasons}
          onSkipAction={handleSkipAction}
          onUndoSkip={handleUndoSkip}
          isLoggingAction={logActionMutation.isPending}
          isSkippingAction={skipActionMutation.isPending}
          undoingEntryId={undoingEntryId}
          undoingSkipId={undoingSkipId}
          isFetchingActions={isFetchingClientActions}
          togglingRowKey={togglingRowKey}
          copiedId={copiedId}
          onCopyId={handleCopyId}
          formatUtcDateTime={formatUtcDateTime}
          onClearFilters={() => {
            setBadgeFilter("all");
            setSearch("");
            setCardsPage(1);
          }}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-grey-5 px-1">
            <span>
              Showing <strong className="text-dark-1">{filteredBookings.length}</strong> client
              {filteredBookings.length === 1 ? "" : "s"}
            </span>
          </div>

          {filteredBookings.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-neutral-tertiary shadow-xs space-y-4">
              <div className="w-14 h-14 mx-auto rounded-3xl bg-neutral-quaternary flex items-center justify-center text-grey-2 border border-neutral-tertiary">
                <Users className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-black text-dark-1">
                  No Client Records Found
                </h3>
                <p className="text-xs text-grey-5 max-w-md mx-auto mt-1">
                  No appointments match your active filter or search for this date.
                </p>
              </div>
              {(badgeFilter !== "all" || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setBadgeFilter("all");
                    setSearch("");
                    setCardsPage(1);
                  }}
                  className="px-4 py-2 text-xs font-black text-primary-base bg-primary-base/10 hover:bg-primary-base/20 rounded-xl transition-all cursor-pointer inline-flex items-center gap-1.5"
                >
                  <span>Reset All Filters</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {paginatedCards.map((booking, idx) => (
                  <ClientActionGridCard
                    key={actionRowKey(booking, idx)}
                    row={booking}
                    onGoalClick={handleOpenGoalModal}
                    onToggleFollowUp={handleToggleRowFollowUp}
                    onOpenNoteDrawer={(r) =>
                      setNoteModalVisit({
                        row: r,
                        noteText: r.intake?.follow_up?.note || "",
                      })
                    }
                    onLogMaps={handleLogMaps}
                    onLogBookNext={handleLogBookNext}
                    onUndoAction={handleUndoAction}
                    skipReasons={windowData?.skip_reasons}
                    onSkipAction={handleSkipAction}
                    onUndoSkip={handleUndoSkip}
                    isLoggingAction={logActionMutation.isPending}
                    isSkippingAction={skipActionMutation.isPending}
                    undoingEntryId={undoingEntryId}
                    undoingSkipId={undoingSkipId}
                    isFetchingActions={isFetchingClientActions}
                    isToggling={Boolean(
                      togglingRowKey &&
                        (togglingRowKey === booking.clubready_user_id ||
                          togglingRowKey === booking.booking_id ||
                          togglingRowKey === actionRowKey(booking, idx))
                    )}
                    copiedId={copiedId}
                    onCopyId={handleCopyId}
                    formatUtcDateTime={formatUtcDateTime}
                  />
                ))}
              </div>

              {/* Action Cards Grid Pagination */}
              {filteredBookings.length > 9 && (
                <ClientActionsPagination
                  currentPage={validCardsPage}
                  totalPages={totalCardsPages}
                  totalItems={filteredBookings.length}
                  pageSize={cardsPageSize}
                  pageSizeOptions={[
                    { label: "9 / page", value: 9 },
                    { label: "12 / page", value: 12 },
                    { label: "18 / page", value: 18 },
                    { label: "24 / page", value: 24 },
                    { label: "All clients", value: 0 },
                  ]}
                  itemLabel="clients"
                  onPageChange={(p) => setCardsPage(p)}
                  onPageSizeChange={(sz) => {
                    setCardsPageSize(sz);
                    setCardsPage(1);
                  }}
                />
              )}
            </>
          )}
        </div>
      )}

      {/* Reusable Goal Modal */}
      <ClientGoalModal
        isOpen={goalModalState.isOpen}
        onClose={() =>
          setGoalModalState((prev) => ({ ...prev, isOpen: false }))
        }
        clubreadyUserId={goalModalState.clubreadyUserId}
        clientName={goalModalState.clientName}
        row={goalModalState.row}
        bookingId={goalModalState.row?.booking_id}
        locationId={goalModalState.locationId}
        day={selectedDate}
        initialGoal={goalModalState.goal}
        staffList={deskStaffList}
        activeStaffId={activeStaffId}
        activeStaffMember={currentStaff}
      />

      {/* Reusable Follow-up Note Slide-over Drawer */}
      <FollowUpNoteModal
        isOpen={Boolean(noteModalVisit)}
        onClose={() => setNoteModalVisit(null)}
        clientName={noteModalVisit?.row.client_name}
        clubreadyUserId={noteModalVisit?.row.clubready_user_id}
        bookingDate={noteModalVisit?.row.booking_date}
        bookingTime={
          noteModalVisit?.row.booking_start
            ? `${noteModalVisit.row.booking_start}${noteModalVisit.row.booking_end ? ` - ${noteModalVisit.row.booking_end}` : ""
            }`
            : undefined
        }
        locationName={noteModalVisit?.row.location_name}
        locationId={noteModalVisit?.row.intake?.location_id}
        intakeReceived={Boolean(noteModalVisit?.row.intake?.form_received)}
        followUp={noteModalVisit?.row.intake?.follow_up}
        onToggleFollowUp={() => {
          if (noteModalVisit) {
            handleToggleRowFollowUp(noteModalVisit.row);
          }
        }}
        isTogglingFollowUp={Boolean(
          noteModalVisit &&
            togglingRowKey &&
            (togglingRowKey === noteModalVisit.row.clubready_user_id ||
              togglingRowKey === noteModalVisit.row.booking_id ||
              togglingRowKey === actionRowKey(noteModalVisit.row, 0))
        )}
        noteText={noteModalVisit?.noteText || ""}
        onChangeNote={(txt) =>
          setNoteModalVisit((prev) =>
            prev ? { ...prev, noteText: txt } : null
          )
        }
        onSave={() => {
          if (noteModalVisit) {
            toggleFollowUpMutation.mutate({
              row: noteModalVisit.row,
              note: noteModalVisit.noteText.trim(),
              uncheck: false,
            });
          }
        }}
        isSaving={toggleFollowUpMutation.isPending}
      />
    </div>
  );
};
