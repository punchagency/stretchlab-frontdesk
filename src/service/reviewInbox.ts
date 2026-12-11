import { api } from "./api";
import type {
  ConversationsResponse,
  ThreadResponse,
  SendMessagePayload,
  SendMessageResponse,
  FetchConversationsParams,
  FetchThreadParams,
  MarkUnreadPayload,
  MarkUnreadResponse,
} from "../types/reviewInbox";

export const getConversations = async (
  params?: FetchConversationsParams
): Promise<ConversationsResponse> => {
  const queryParams: Record<string, string | number | boolean> = {};

  if (params?.location_id && params.location_id !== "all") {
    queryParams.location_id = params.location_id;
  }
  if (params?.unread_only) {
    queryParams.unread_only = true;
  }
  if (params?.page !== undefined) {
    queryParams.page = params.page;
  }
  if (params?.page_size !== undefined) {
    queryParams.page_size = params.page_size;
  }
  if (params?.limit) {
    queryParams.limit = params.limit;
  }

  const { data } = await api.get<ConversationsResponse>("/admin/review/conversations", {
    params: queryParams,
  });
  return data;
};

export const getConversationThread = async (
  params: FetchThreadParams,
  signal?: AbortSignal
): Promise<ThreadResponse> => {
  const queryParams: Record<string, string | number | boolean> = {
    client_number: params.client_number,
    mark_read: params.mark_read ?? true,
  };
  if (params.limit) {
    queryParams.limit = params.limit;
  }

  const { data } = await api.get<ThreadResponse>("/admin/review/conversation", {
    params: queryParams,
    signal,
  });
  return data;
};

export const sendReviewMessage = async (
  payload: SendMessagePayload
): Promise<SendMessageResponse> => {
  const { data } = await api.post<SendMessageResponse>(
    "/admin/review/send-message",
    payload
  );
  return data;
};

export const markConversationUnread = async (
  payload: MarkUnreadPayload
): Promise<MarkUnreadResponse> => {
  const { data } = await api.post<MarkUnreadResponse>(
    "/admin/review/conversation/mark-unread",
    payload
  );
  return data;
};

export const getReviewLocations = async () => {
  try {
    const { data } = await api.get("/admin/review/get-location");
    if (Array.isArray(data?.locations)) return data.locations;
    if (Array.isArray(data?.data)) return data.data;
    if (Array.isArray(data)) return data;
    return [];
  } catch {
    return [];
  }
};
