export interface ConversationItem {
  client_number: string;
  client_name: string | null;
  last_message: string | null;
  last_message_at: string | null;
  last_direction?: "inbound" | "outbound" | null;
  last_status?: string | null;
  message_count?: number;
  unread_count: number;
  location_id: number | null;
  location_name: string | null;
}

export interface ConversationsPagination {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  has_more: boolean;
}

export interface ConversationsResponse {
  status: string;
  conversations: ConversationItem[];
  total: number;
  unread_total?: number;
  truncated?: boolean;
  pagination?: ConversationsPagination;
  limit?: number;
  offset?: number;
  has_more?: boolean;
}

export interface ChatMessage {
  id: string | number;
  client_number: string;
  client_name?: string | null;
  body: string;
  direction: "inbound" | "outbound";
  status?: "queued" | "sending" | "sent" | "delivered" | "undelivered" | "failed" | "received" | string;
  delivery_status?: string;
  error_code?: string | number | null;
  error_message?: string | null;
  twilio_error_code?: string | number | null;
  twilio_error_message?: string | null;
  source: "automation" | "agent" | "staff_reply" | "client" | "inbound" | string;
  sent_by?: number | null;
  sender_user_id?: number | null;
  read_at?: string | null;
  created_at: string;
  location_id?: number | null;
  location_name?: string | null;
}

export interface ThreadResponse {
  status: string;
  client_number: string;
  client_name: string | null;
  messages: ChatMessage[];
  total?: number;
}

export interface SendMessagePayload {
  client_number: string;
  body: string;
  location_id?: number;
}

export interface SendMessageResponse {
  status: string;
  message?: string;
  message_log?: ChatMessage;
}

export interface FetchConversationsParams {
  location_id?: number | string;
  unread_only?: boolean;
  page?: number;
  page_size?: number;
  limit?: number;
  offset?: number;
  scan?: number;
}

export interface FetchThreadParams {
  client_number: string;
  mark_read?: boolean;
  limit?: number;
}

export interface MarkUnreadPayload {
  client_number: string;
  message_id?: number;
}

export interface MarkUnreadResponse {
  status: string;
  client_number: string;
  message_id: number;
}
