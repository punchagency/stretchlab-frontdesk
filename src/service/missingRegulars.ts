import { api } from "./api";
import type {
  DeskHandoffStatus,
  DeskMissingRegularItem,
  DeskMissingRegularsResponse,
  UpdateDeskHandoffPayload,
} from "../types/missingRegulars";

export const getDeskMissingRegulars = async (params?: {
  status?: DeskHandoffStatus | "all";
  days?: number;
}): Promise<DeskMissingRegularsResponse> => {
  const response = await api.get<DeskMissingRegularsResponse>(
    "/frontdesk/missing-regulars",
    {
      params: {
        status: params?.status ?? "all",
        days: params?.days ?? 14,
      },
    }
  );
  return response.data;
};

export const updateDeskMissingRegular = async (
  actionId: number,
  body: UpdateDeskHandoffPayload
): Promise<{ status: "success"; action: DeskMissingRegularItem }> => {
  const response = await api.patch<{
    status: "success";
    action: DeskMissingRegularItem;
  }>(`/frontdesk/missing-regulars/${actionId}`, body);
  return response.data;
};
