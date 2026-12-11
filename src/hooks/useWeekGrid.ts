import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createFrontDeskWeekGridAction,
  getFrontDeskFlexologists,
  getFrontDeskWeekGrid,
  undoFrontDeskWeekGridAction,
} from "../service/weekGrid";
import type { FrontDeskCreateWeekGridActionBody } from "../types/weekGrid";
import { renderErrorToast, renderSuccessToast } from "../utils/toast";

export const FRONTDESK_WEEK_GRID_KEYS = {
  all: ["frontdesk-week-grid"] as const,
  flexologists: (locationFilter?: string) =>
    ["frontdesk-flexologists", locationFilter || "all"] as const,
  grid: (flexologist: string, weekStart?: string, location?: string) =>
    ["frontdesk-week-grid", flexologist, weekStart || "current", location || "all"] as const,
};

export const useFrontDeskFlexologists = (params?: {
  location?: string;
  location_id?: string;
}) => {
  return useQuery({
    queryKey: FRONTDESK_WEEK_GRID_KEYS.flexologists(
      params?.location_id || params?.location
    ),
    queryFn: () => getFrontDeskFlexologists(params),
    staleTime: 3 * 60 * 1000,
    retry: false,
  });
};

export const useFrontDeskWeekGrid = (
  flexologist: string | null,
  weekStart?: string,
  location?: string
) => {
  return useQuery({
    queryKey: FRONTDESK_WEEK_GRID_KEYS.grid(
      flexologist || "",
      weekStart,
      location
    ),
    queryFn: () =>
      getFrontDeskWeekGrid({
        flexologist: flexologist as string,
        week_start: weekStart,
        location: location || undefined,
      }),
    enabled: Boolean(flexologist),
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
    retry: false,
  });
};

export const useCreateFrontDeskWeekGridAction = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: FrontDeskCreateWeekGridActionBody) =>
      createFrontDeskWeekGridAction(body),
    onSuccess: (_res, variables) => {
      queryClient.invalidateQueries({ queryKey: FRONTDESK_WEEK_GRID_KEYS.all });
      queryClient.invalidateQueries({ queryKey: ["frontdesk-missing-regulars"] });
      if (variables.action_type === "reached_out") {
        renderSuccessToast(`Logged reach-out for ${variables.client_name}.`);
      } else if (variables.action_type === "snooze") {
        renderSuccessToast(`Snoozed ${variables.client_name}.`);
      } else {
        renderSuccessToast(`Action saved for ${variables.client_name}.`);
      }
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      renderErrorToast(msg || "Could not save outreach action. Please try again.");
    },
  });
};

export const useUndoFrontDeskWeekGridAction = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      actionId,
      staffId,
    }: {
      actionId: number;
      staffId?: number | null;
    }) => undoFrontDeskWeekGridAction(actionId, staffId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FRONTDESK_WEEK_GRID_KEYS.all });
      queryClient.invalidateQueries({ queryKey: ["frontdesk-missing-regulars"] });
      renderSuccessToast("Action undone.");
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      renderErrorToast(msg || "Could not undo action.");
    },
  });
};
