import { useEffect, useRef } from "react";
import {
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import {
  getConversations,
  getConversationThread,
  sendReviewMessage,
  markConversationUnread,
  getReviewLocations,
} from "../service/reviewInbox";
import type {
  FetchConversationsParams,
  MarkUnreadPayload,
  SendMessagePayload,
  ConversationsResponse,
  ThreadResponse,
} from "../types/reviewInbox";

export const REVIEW_INBOX_KEYS = {
  conversations: (params?: FetchConversationsParams) =>
    ["review-inbox", "conversations", params] as const,
  thread: (clientNumber: string | null) =>
    ["review-inbox", "thread", clientNumber] as const,
  locations: () => ["review-inbox", "locations"] as const,
};

export const optimisticallyMarkConversationRead = (
  queryClient: QueryClient,
  clientNumber: string
): boolean => {
  let clearedAny = false;

  queryClient.setQueriesData<InfiniteData<ConversationsResponse>>(
    { queryKey: ["review-inbox", "conversations"] },
    (oldData) => {
      if (!oldData || !oldData.pages) return oldData;

      let threadClearedInQuery = false;

      const updatedPages = oldData.pages.map((page) => {
        let pageModified = false;
        const newConversations = page.conversations.map((c) => {
          if (c.client_number === clientNumber && c.unread_count > 0) {
            threadClearedInQuery = true;
            clearedAny = true;
            pageModified = true;
            return { ...c, unread_count: 0 };
          }
          return c;
        });

        if (!pageModified) return page;
        return { ...page, conversations: newConversations };
      });

      if (!threadClearedInQuery) return oldData;

      const newPages = updatedPages.map((page) => ({
        ...page,
        unread_total:
          page.unread_total !== undefined
            ? Math.max(0, page.unread_total - 1)
            : page.unread_total,
      }));

      return { ...oldData, pages: newPages };
    }
  );

  return clearedAny;
};

export const optimisticallyMarkConversationUnread = (
  queryClient: QueryClient,
  clientNumber: string
) => {
  queryClient.setQueriesData<InfiniteData<ConversationsResponse>>(
    { queryKey: ["review-inbox", "conversations"] },
    (oldData) => {
      if (!oldData || !oldData.pages) return oldData;

      let threadMarkedInQuery = false;

      const updatedPages = oldData.pages.map((page) => {
        let pageModified = false;
        const newConversations = page.conversations.map((c) => {
          if (c.client_number === clientNumber && c.unread_count === 0) {
            threadMarkedInQuery = true;
            pageModified = true;
            return { ...c, unread_count: 1 };
          }
          return c;
        });

        if (!pageModified) return page;
        return { ...page, conversations: newConversations };
      });

      if (!threadMarkedInQuery) return oldData;

      const newPages = updatedPages.map((page) => ({
        ...page,
        unread_total:
          page.unread_total !== undefined
            ? page.unread_total + 1
            : page.unread_total,
      }));

      return { ...oldData, pages: newPages };
    }
  );
};

export const reloadConversationsPage1 = (queryClient: QueryClient) => {
  queryClient.setQueriesData<InfiniteData<ConversationsResponse>>(
    { queryKey: ["review-inbox", "conversations"] },
    (oldData) => {
      if (!oldData || !oldData.pages || oldData.pages.length === 0) return oldData;
      return {
        pageParams: [1],
        pages: [oldData.pages[0]],
      };
    }
  );
  queryClient.invalidateQueries({
    queryKey: ["review-inbox", "conversations"],
  });
};

export const useReviewLocations = () => {
  return useQuery({
    queryKey: REVIEW_INBOX_KEYS.locations(),
    queryFn: getReviewLocations,
    staleTime: 10 * 60 * 1000,
  });
};

export const useInfiniteConversations = (
  params: {
    location_id?: number | string;
    unread_only?: boolean;
    page_size?: number;
  } = {},
  refetchIntervalMs: number = 15000
) => {
  return useInfiniteQuery({
    queryKey: [
      "review-inbox",
      "conversations",
      {
        location_id: params.location_id,
        unread_only: params.unread_only,
        page_size: params.page_size ?? 50,
      },
    ],
    queryFn: ({ pageParam = 1 }) =>
      getConversations({
        location_id: params.location_id,
        unread_only: params.unread_only,
        page: pageParam as number,
        page_size: params.page_size ?? 50,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      if (lastPage.pagination?.has_more) {
        return lastPage.pagination.page + 1;
      }
      return undefined;
    },
    refetchInterval: refetchIntervalMs,
    staleTime: 5000,
  });
};

export const useConversations = (
  params?: FetchConversationsParams,
  refetchIntervalMs: number = 15000
) => {
  return useQuery<ConversationsResponse>({
    queryKey: ["review-inbox", "conversations-single", params],
    queryFn: () => getConversations(params),
    refetchInterval: refetchIntervalMs,
    staleTime: 5000,
    placeholderData: (previousData) => previousData,
  });
};

export const useConversationThread = (
  clientNumber: string | null,
  markRead: boolean = true,
  refetchIntervalMs: number = 5000
) => {
  const queryClient = useQueryClient();
  const lastMarkedReadRef = useRef<string | null>(null);

  useEffect(() => {
    if (!clientNumber) {
      lastMarkedReadRef.current = null;
    }
  }, [clientNumber]);

  return useQuery<ThreadResponse>({
    queryKey: REVIEW_INBOX_KEYS.thread(clientNumber),
    queryFn: async ({ signal }) => {
      if (!clientNumber) {
        throw new Error("Client number is required");
      }
      const isInitialOpen = markRead && lastMarkedReadRef.current !== clientNumber;
      const hadUnread = isInitialOpen
        ? optimisticallyMarkConversationRead(queryClient, clientNumber)
        : false;

      const data = await getConversationThread(
        {
          client_number: clientNumber,
          mark_read: markRead,
        },
        signal
      );

      if (isInitialOpen) {
        lastMarkedReadRef.current = clientNumber;
        if (hadUnread) {
          reloadConversationsPage1(queryClient);
        }
      }

      return data;
    },
    enabled: Boolean(clientNumber),
    refetchInterval: clientNumber ? refetchIntervalMs : false,
    staleTime: 2000,
  });
};

export const useMarkConversationUnread = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: MarkUnreadPayload) => markConversationUnread(payload),
    onSuccess: (_, variables) => {
      optimisticallyMarkConversationUnread(queryClient, variables.client_number);
      queryClient.removeQueries({
        queryKey: REVIEW_INBOX_KEYS.thread(variables.client_number),
      });
      reloadConversationsPage1(queryClient);
    },
  });
};

export const useSendReviewMessage = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: SendMessagePayload) => sendReviewMessage(payload),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({
        queryKey: REVIEW_INBOX_KEYS.thread(variables.client_number),
      });

      reloadConversationsPage1(queryClient);

      if (data.message_log) {
        queryClient.setQueryData<ThreadResponse>(
          REVIEW_INBOX_KEYS.thread(variables.client_number),
          (old) => {
            if (!old) return old;
            const exists = old.messages.some((m) => m.id === data.message_log?.id);
            if (exists) return old;
            return {
              ...old,
              messages: [...old.messages, data.message_log!],
            };
          }
        );
      }
    },
  });
};
