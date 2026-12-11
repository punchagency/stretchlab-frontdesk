import { api } from "./api";

export const getGiftcardList = async () => {
  const response = await api.get("/stretchnote/settings/get-giftcard-list");
  return response;
};

export const saveGiftcard = async (giftcard_id: string) => {
  const response = await api.post("/stretchnote/settings/save-giftcard", {
    giftcard_id,
  });
  return response;
};

export const getMyRewards = async () => {
  const response = await api.get("/stretchnote/settings/my-rewards");
  return response;
};

export interface ReviewSubscriptionStatus {
  active: boolean;
  allowed: boolean;
  blocked_message: string | null;
  billing_state: "exempt" | "subscribed" | "lapsed" | "no_subscription";
}

export const getReviewSubscriptionStatus =
  async (): Promise<ReviewSubscriptionStatus> => {
    const response = await api.get("/admin/review/subscription-status");
    const data = response.data || {};
    return {
      active: Boolean(data.active),
      allowed: data.allowed !== false,
      blocked_message: data.blocked_message ?? null,
      billing_state: data.billing_state || "no_subscription",
    };
  };
