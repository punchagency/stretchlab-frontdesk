import React, { useState, useMemo, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useInfiniteConversations,
  useConversationThread,
  useSendReviewMessage,
  useMarkConversationUnread,
  useReviewLocations,
  REVIEW_INBOX_KEYS,
} from "../../../hooks/useReviewInbox";
import { ConversationList } from "./ConversationList";
import { ChatThreadView } from "./ChatThreadView";
import { toast } from "sonner";

export const ReviewInboxView: React.FC = () => {
  const [selectedClientNumber, setSelectedClientNumber] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [locationId, setLocationId] = useState("all");
  const [mobileActiveView, setMobileActiveView] = useState<"list" | "thread">("list");

  const { data: locationsData = [] } = useReviewLocations();

  const {
    data: conversationsData,
    isLoading: isLoadingConversations,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch: refetchConversations,
  } = useInfiniteConversations({
    location_id: locationId === "all" ? undefined : locationId,
    unread_only: unreadOnly,
    page_size: 50,
  });

  const {
    data: threadData,
    isLoading: isLoadingThread,
    refetch: refetchThread,
  } = useConversationThread(selectedClientNumber, true);

  const sendMessageMutation = useSendReviewMessage();
  const markUnreadMutation = useMarkConversationUnread();
  const queryClient = useQueryClient();

  const handleSelectClient = (clientNum: string) => {
    setSelectedClientNumber(clientNum);
    setMobileActiveView("thread");
  };

  const handleMarkUnread = async (clientNum: string) => {
    await queryClient.cancelQueries({
      queryKey: REVIEW_INBOX_KEYS.thread(clientNum),
    });

    try {
      await markUnreadMutation.mutateAsync({ client_number: clientNum });
      if (selectedClientNumber === clientNum) {
        setSelectedClientNumber(null);
        setMobileActiveView("list");
      }
      toast.success("Conversation marked as unread");
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        "Failed to mark conversation as unread";
      toast.error(msg);
    }
  };

  const handleSendMessage = async (body: string) => {
    if (!selectedClientNumber) return;

    try {
      const response = await sendMessageMutation.mutateAsync({
        client_number: selectedClientNumber,
        body,
        location_id: locationId !== "all" ? Number(locationId) : undefined,
      });

      if (response.status === "success" || response.message_log) {
        toast.success("Message sent successfully");
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const serverMsg =
        err?.response?.data?.error || err?.response?.data?.message;

      if (status === 403) {
        toast.error(
          serverMsg ||
            "Cannot text a client who has no existing thread or review queue entry."
        );
      } else if (status === 409) {
        toast.error(
          serverMsg ||
            "Client has opted out (STOP) or studio phone is unprovisioned."
        );
      } else if (status === 502) {
        toast.error(serverMsg || "Twilio delivery error. Please try again.");
      } else {
        toast.error(serverMsg || "Failed to send message");
      }
    }
  };

  const conversations = useMemo(() => {
    if (!conversationsData?.pages) return [];
    return conversationsData.pages.flatMap((page) => page.conversations || []);
  }, [conversationsData]);

  const firstPage = conversationsData?.pages?.[0];
  const totalCount =
    firstPage?.pagination?.total ?? firstPage?.total ?? conversations.length;
  const unreadTotal = firstPage?.unread_total;
  const isTruncated = Boolean(firstPage?.truncated);
  const hasMore = Boolean(hasNextPage);
  const isLoadingMore = isFetchingNextPage;

  const handleLoadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const activeThreadMessages = threadData?.messages || [];
  const activeConversation = conversations.find(
    (c) => c.client_number === selectedClientNumber
  );
  const activeClientName =
    threadData?.client_name ||
    activeConversation?.client_name ||
    null;

  const canMarkActiveThreadUnread = Boolean(
    selectedClientNumber &&
      !isLoadingThread &&
      activeThreadMessages.some((m) => m.direction === "inbound") &&
      (activeConversation?.unread_count ?? 0) === 0
  );

  const markingUnreadClientNumber = markUnreadMutation.isPending
    ? markUnreadMutation.variables?.client_number ?? null
    : null;

  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  const handleManualRefresh = async () => {
    setIsManualRefreshing(true);
    try {
      await Promise.all([refetchThread(), refetchConversations()]);
    } finally {
      setIsManualRefreshing(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-16rem)] min-h-[550px] max-h-[900px] w-full overflow-hidden rounded-3xl border border-neutral-tertiary bg-white shadow-xs">
      <div className="flex-1 flex overflow-hidden w-full relative">
        {/* Left Panel: Conversation List */}
        <div
          className={`w-full sm:w-[320px] md:w-[350px] lg:w-[380px] shrink-0 h-full overflow-hidden ${mobileActiveView === "thread" ? "hidden sm:block" : "block"
            }`}
        >
          <ConversationList
            conversations={conversations}
            selectedClientNumber={selectedClientNumber}
            onSelectClientNumber={handleSelectClient}
            isLoading={isLoadingConversations}
            isLoadingMore={isLoadingMore}
            hasMore={hasMore}
            onLoadMore={handleLoadMore}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            unreadOnly={unreadOnly}
            onUnreadOnlyChange={setUnreadOnly}
            locationId={locationId}
            onLocationIdChange={setLocationId}
            locationsList={locationsData}
            totalCount={totalCount}
            unreadTotal={unreadTotal}
            isTruncated={isTruncated}
            onMarkUnread={handleMarkUnread}
            markingUnreadClientNumber={markingUnreadClientNumber}
          />
        </div>

        {/* Right Panel: Chat Thread View */}
        <div
          className={`flex-1 h-full overflow-hidden w-full ${mobileActiveView === "list" ? "hidden sm:flex" : "flex"
            }`}
        >
          <ChatThreadView
            clientNumber={selectedClientNumber}
            clientName={activeClientName}
            messages={activeThreadMessages}
            isLoading={isLoadingThread}
            isRefreshing={isManualRefreshing}
            onRefresh={handleManualRefresh}
            onSendMessage={handleSendMessage}
            isSending={sendMessageMutation.isPending}
            canMarkUnread={canMarkActiveThreadUnread}
            onMarkUnread={
              selectedClientNumber
                ? () => handleMarkUnread(selectedClientNumber)
                : undefined
            }
            isMarkingUnread={
              Boolean(selectedClientNumber) &&
              markingUnreadClientNumber === selectedClientNumber
            }
            onBackToList={() => setMobileActiveView("list")}
          />
        </div>
      </div>
    </div>
  );
};
