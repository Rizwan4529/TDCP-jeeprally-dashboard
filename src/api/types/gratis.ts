/** Rally gratis list: CNIC/passport numbers whose entry fee is waived. */
export type GratisIdType = "cnic" | "passport";

export type CheckGratisPayload = {
  id_type: GratisIdType;
  id_number: string;
};

/** `data` of POST /rally/:eventId/gratis/check. */
export type GratisCheckResult = {
  isGratis: boolean;
  id_type: GratisIdType;
  id_number: string;
};

export type CheckGratisResponse = {
  success: boolean;
  message: string;
  data: GratisCheckResult;
};
