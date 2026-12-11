import React from "react";
import { Mail } from "lucide-react";
import type { ConversationItem } from "../../../types/reviewInbox";

import { formatMessageRelativeTime } from "../../../utils/date";

interface ConversationListItemProps {
  item: ConversationItem;
  isSelected: boolean;
  onSelect: (clientNumber: string) => void;
  onMarkUnread?: (clientNumber: string) => void;
  isMarkingUnread?: boolean;
}

export const ConversationListItem: React.FC<ConversationListItemProps> = ({
  item,
  isSelected,
  onSelect,
  onMarkUnread,
  isMarkingUnread = false,
}) => {
  const displayName = item.client_name || item.client_number;
  const initial = displayName.trim().charAt(0).toUpperCase() || "?";
  const canQuickMarkUnread = Boolean(
    onMarkUnread && item.unread_count === 0 && item.last_direction === "inbound"
  );


  return (
    <div
      onClick={() => onSelect(item.client_number)}
      className={`group relative flex items-start gap-3 p-4 cursor-pointer transition-all duration-200 w-full overflow-hidden border-b border-neutral-tertiary/60 ${
        isSelected
          ? "bg-primary-light border-l-4 border-l-primary-base font-bold"
          : "hover:bg-neutral-quaternary/60 border-l-4 border-l-transparent"
      }`}
    >
      {/* Avatar */}
      <div className="relative shrink-0 mt-0.5">
        <div
          className={`w-10 h-10 rounded-2xl flex items-center justify-center font-black text-sm uppercase shadow-xs transition-all duration-200 ${
            isSelected
              ? "bg-primary-base text-white shadow-md shadow-primary-base/20"
              : "bg-neutral-quaternary text-dark-1 border border-neutral-tertiary group-hover:bg-primary-base/10 group-hover:text-primary-base"
          }`}
        >
          {initial}
        </div>
        {item.unread_count > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-accent-base text-white text-[10px] font-black flex items-center justify-center border-2 border-white animate-pulse shadow-xs">
            {item.unread_count > 99 ? "99+" : item.unread_count}
          </span>
        )}
      </div>

      {/* Content Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1 mb-0.5">
          <h4
            className={`text-xs sm:text-sm truncate ${
              item.unread_count > 0 ? "font-black text-dark-1" : "font-bold text-dark-1"
            }`}
          >
            {displayName}
          </h4>
          <div className="flex items-center gap-1 shrink-0">
            {canQuickMarkUnread && (
              <button
                type="button"
                disabled={isMarkingUnread}
                title="Mark as unread"
                aria-label={`Mark ${displayName} as unread`}
                onClick={(e) => {
                  e.stopPropagation();
                  onMarkUnread?.(item.client_number);
                }}
                className="p-1 rounded-md text-grey-5 hover:text-primary-base hover:bg-primary-base/10 transition-colors cursor-pointer sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 disabled:opacity-40"
              >
                <Mail className="w-3.5 h-3.5" />
              </button>
            )}
            <span className="text-[10px] text-grey-5 font-medium">
              {formatMessageRelativeTime(item.last_message_at)}
            </span>
          </div>
        </div>

        {item.client_name && (
          <p className="text-[11px] text-grey-5 font-mono truncate mb-1">
            {item.client_number}
          </p>
        )}

        <div className="flex items-center justify-between gap-1.5 mt-0.5">
          <p
            className={`text-xs truncate flex-1 ${
              item.unread_count > 0 ? "text-dark-1 font-bold" : "text-grey-5 font-medium"
            }`}
          >
            {item.last_message || <span className="italic text-grey-2">No messages yet</span>}
          </p>

          {item.location_name && (
            <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-primary-base/10 text-primary-base shrink-0 truncate max-w-[85px] border border-primary-base/20">
              {item.location_name}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
