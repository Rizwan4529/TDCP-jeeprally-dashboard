import { useQuery, type QueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/api/query-keys";
import { checkGratis } from "@/api/services/gratis";
import type { GratisCheckResult, GratisIdType } from "@/api/types/gratis";

function gratisQueryOptions(
  eventId: string,
  idType: GratisIdType,
  idNumber: string,
) {
  return {
    queryKey: queryKeys.rally.gratisCheck(eventId, idType, idNumber),
    queryFn: () => checkGratis(eventId, { id_type: idType, id_number: idNumber }),
  };
}

/**
 * Gratis status of an ID for the rally. Always stale, so it is checked again
 * each time `enabled` turns on (every time the driver reaches the last step).
 */
export function useGratisCheckQuery(
  eventId: string,
  idType: GratisIdType,
  idNumber: string,
  enabled = true,
) {
  return useQuery<GratisCheckResult, Error>({
    ...gratisQueryOptions(eventId, idType, idNumber),
    enabled: Boolean(eventId) && Boolean(idNumber) && enabled,
    staleTime: 0,
    retry: 1,
  });
}

/**
 * Gratis status for the moment of submitting: reuses a check made within
 * `maxAgeMs`, otherwise asks the server again. Throws if the check fails.
 */
export function fetchGratisCheck(
  queryClient: QueryClient,
  eventId: string,
  idType: GratisIdType,
  idNumber: string,
  maxAgeMs = 0,
) {
  return queryClient.fetchQuery({
    ...gratisQueryOptions(eventId, idType, idNumber),
    staleTime: maxAgeMs,
  });
}
