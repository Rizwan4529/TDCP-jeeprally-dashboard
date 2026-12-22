import { apiClient } from "@/api/client";
import type {
  CheckGratisPayload,
  CheckGratisResponse,
  GratisCheckResult,
} from "@/api/types/gratis";

/**
 * Whether this CNIC/passport is on the rally's gratis list (entry fee waived).
 * The backend ignores spaces and dashes in the number.
 */
export async function checkGratis(
  eventId: string,
  payload: CheckGratisPayload,
): Promise<GratisCheckResult> {
  const { data } = await apiClient.post<CheckGratisResponse>(
    `/rally/${eventId}/gratis/check`,
    payload,
  );
  return {
    isGratis: data?.data?.isGratis === true,
    id_type: data?.data?.id_type ?? payload.id_type,
    id_number: data?.data?.id_number ?? payload.id_number,
  };
}
