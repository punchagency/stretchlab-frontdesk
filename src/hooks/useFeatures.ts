import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getUserCookie } from "../utils/user";
import { decodeTokenFeatures, fetchMyFeatures } from "../service/features";
import type { FeatureDetail, FeatureLocation } from "../types/features";

export const FEATURES_ME_QUERY_KEY = ["features-me"] as const;

export const useFeatures = (enabled = true) => {
  const queryClient = useQueryClient();
  const token = getUserCookie();

  const tokenFeatures = useMemo(() => decodeTokenFeatures(token), [token]);

  const query = useQuery({
    queryKey: [...FEATURES_ME_QUERY_KEY, token ?? "anon"],
    queryFn: fetchMyFeatures,
    enabled: enabled && Boolean(token),
    staleTime: 30_000,
    refetchOnWindowFocus: "always",
    refetchInterval: 2 * 60 * 1000,
    retry: 1,
  });

  const activeSet = useMemo(() => {
    const list = query.data?.features ?? tokenFeatures;
    return new Set<string>(list);
  }, [query.data?.features, tokenFeatures]);

  const has = useCallback((key: string): boolean => activeSet.has(key), [activeSet]);

  const detailsFor = useCallback(
    (key: string): FeatureDetail | undefined => query.data?.details?.[key],
    [query.data?.details]
  );

  const locationsFor = useCallback(
    (key: string): FeatureLocation[] => query.data?.details?.[key]?.locations ?? [],
    [query.data?.details]
  );

  const allMyLocations = useCallback(
    (key: string): boolean => query.data?.details?.[key]?.all_my_locations ?? true,
    [query.data?.details]
  );

  const invalidate = useCallback(() => {
    return queryClient.invalidateQueries({ queryKey: FEATURES_ME_QUERY_KEY });
  }, [queryClient]);

  return {
    features: Array.from(activeSet),
    has,
    detailsFor,
    locationsFor,
    allMyLocations,
    isLoaded: Boolean(query.data) || query.isError || tokenFeatures.length > 0,
    isFetching: query.isFetching,
    refetch: query.refetch,
    invalidate,
  };
};
