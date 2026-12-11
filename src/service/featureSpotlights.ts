import { api } from "./api";

export interface FeatureSpotlightLocation {
  location_id: number;
  location_name: string;
}

export interface FeatureSpotlight {
  feature_id: string;
  name: string;
  location_id: number;
  location_name: string;
  location_ids?: number[];
  locations?: FeatureSpotlightLocation[];
  spotlight_version: number;
  eyebrow: string;
  headline: string;
  subheadline: string | null;
  body: string;
  prompt: string;
  primary_cta: string;
  secondary_cta: string;
}

export interface FeatureSuggestionConfirmation {
  headline: string;
  body: string;
  subtext: string;
  cta: string;
}

export interface SubmitFeatureSuggestionResponse {
  status: "success";
  suggested: boolean;
  already_suggested: boolean;
  impersonated?: boolean;
  location_ids?: number[];
  confirmation?: FeatureSuggestionConfirmation;
  message?: string;
}

export const getFeatureSpotlights = async (locationId?: number) => {
  const response = await api.get<{
    status: "success";
    spotlights: FeatureSpotlight[];
  }>("/features/spotlights", {
    params: locationId ? { location_id: locationId } : undefined,
  });
  return response.data.spotlights || [];
};

export const recordSpotlightInteraction = async (
  featureId: string,
  action: "viewed" | "dismissed",
  locationIds?: number[]
) => {
  const payload: { action: "viewed" | "dismissed"; location_ids?: number[] } = {
    action,
  };
  if (locationIds && locationIds.length > 0) {
    payload.location_ids = locationIds;
  }
  const response = await api.post(
    `/features/${encodeURIComponent(featureId)}/spotlight-interactions`,
    payload
  );
  return response.data;
};

export const submitFeatureSuggestion = async (
  featureId: string,
  locationIds?: number[]
) => {
  const payload =
    locationIds && locationIds.length > 0
      ? { location_ids: locationIds }
      : {};
  const response = await api.post<SubmitFeatureSuggestionResponse>(
    `/features/${encodeURIComponent(featureId)}/suggestions`,
    payload
  );
  return response.data;
};
