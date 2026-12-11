import { api } from "./api";
import type {
  FrontDeskCreateWeekGridActionBody,
  FrontDeskFlexologistsResponse,
  WeekGridResponse,
} from "../types/weekGrid";

const getTimezoneHeaders = () => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz ? { "X-Client-Timezone": tz } : undefined;
  } catch {
    return undefined;
  }
};

export const getFrontDeskFlexologists = async (params?: {
  location?: string;
  location_id?: string;
}): Promise<FrontDeskFlexologistsResponse> => {
  const response = await api.get<FrontDeskFlexologistsResponse>(
    "/frontdesk/flexologists",
    {
      params: {
        ...(params?.location_id ? { location_id: params.location_id } : {}),
        ...(params?.location && !params?.location_id
          ? { location: params.location }
          : {}),
      },
      headers: getTimezoneHeaders(),
    }
  );
  return response.data;
};

export const getFrontDeskWeekGrid = async (params: {
  flexologist: string;
  week_start?: string;
  location?: string;
}): Promise<WeekGridResponse> => {
  const response = await api.get<WeekGridResponse>("/process/week_grid", {
    params: {
      flexologist: params.flexologist,
      ...(params.week_start ? { week_start: params.week_start } : {}),
      ...(params.location ? { location: params.location } : {}),
    },
    headers: getTimezoneHeaders(),
  });
  return response.data;
};

export const createFrontDeskWeekGridAction = async (
  body: FrontDeskCreateWeekGridActionBody
): Promise<{ status: "success"; action: unknown }> => {
  const response = await api.post<{ status: "success"; action: unknown }>(
    "/process/week_grid/actions",
    body,
    {
      headers: getTimezoneHeaders(),
    }
  );
  return response.data;
};

export const undoFrontDeskWeekGridAction = async (
  actionId: number,
  staffId?: number | null
): Promise<{ status: "success"; action: unknown }> => {
  const response = await api.delete<{ status: "success"; action: unknown }>(
    `/process/week_grid/actions/${actionId}`,
    {
      params: staffId ? { staff_id: staffId } : undefined,
      headers: getTimezoneHeaders(),
    }
  );
  return response.data;
};
