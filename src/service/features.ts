import { jwtDecode } from "jwt-decode";
import { api } from "./api";
import type { FeaturesMeResponse } from "../types/features";

interface TokenFeatureClaims {
  features?: string[];
}

export const decodeTokenFeatures = (token: string | null | undefined): string[] => {
  if (!token) return [];
  try {
    const decoded = jwtDecode<TokenFeatureClaims>(token);
    if (Array.isArray(decoded?.features)) {
      return decoded.features.filter((k): k is string => typeof k === "string");
    }
    return [];
  } catch {
    return [];
  }
};

export const fetchMyFeatures = async (): Promise<FeaturesMeResponse> => {
  const res = await api.get<FeaturesMeResponse>("/features/me");
  return res.data;
};

export const isFeatureOffError = (error: unknown): boolean => {
  const err = error as {
    response?: {
      status?: number;
      data?: { reason?: string };
    };
  };
  return err?.response?.status === 403 && err?.response?.data?.reason === "feature_off";
};
