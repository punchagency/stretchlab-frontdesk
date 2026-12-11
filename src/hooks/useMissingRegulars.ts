import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { renderErrorToast, renderSuccessToast } from "../utils/toast";
import {
  getDeskMissingRegulars,
  updateDeskMissingRegular,
} from "../service/missingRegulars";
import type {
  DeskHandoffStatus,
  DeskMissingRegularsResponse,
  UpdateDeskHandoffPayload,
} from "../types/missingRegulars";

export const DESK_MISSING_REGULARS_KEYS = {
  all: ["frontdesk-missing-regulars"] as const,
  list: (status: DeskHandoffStatus | "all", days: number) =>
    ["frontdesk-missing-regulars", status, days] as const,
};

export const useDeskMissingRegulars = (
  status: DeskHandoffStatus | "all" = "all",
  days: number = 14,
  enabled: boolean = true
) => {
  return useQuery<DeskMissingRegularsResponse>({
    queryKey: DESK_MISSING_REGULARS_KEYS.list(status, days),
    queryFn: () => getDeskMissingRegulars({ status, days }),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
    enabled,
  });
};

export const useDeskMissingRegularsOpenCount = (enabled: boolean = true) => {
  return useQuery<DeskMissingRegularsResponse>({
    queryKey: DESK_MISSING_REGULARS_KEYS.list("open", 14),
    queryFn: () => getDeskMissingRegulars({ status: "open", days: 14 }),
    staleTime: 2 * 60 * 1000,
    refetchInterval: 3 * 60 * 1000,
    refetchOnWindowFocus: false,
    enabled,
  });
};

export const useUpdateDeskMissingRegular = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      actionId,
      body,
    }: {
      actionId: number;
      body: UpdateDeskHandoffPayload;
      clientName?: string;
    }) => updateDeskMissingRegular(actionId, body),
    onSuccess: (_data, variables) => {
      const target = variables.clientName || "client";
      if (variables.body.desk_status === "done") {
        renderSuccessToast(`Marked ${target} as done.`);
      } else if (variables.body.desk_status === "dismissed") {
        renderSuccessToast(`Dismissed handoff for ${target}.`);
      } else {
        renderSuccessToast(`Reopened handoff for ${target}.`);
      }
      queryClient.invalidateQueries({
        queryKey: DESK_MISSING_REGULARS_KEYS.all,
      });
    },
    onError: (err: any) => {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        "Could not update handoff status. Please try again.";
      renderErrorToast(msg);
    },
  });
};
