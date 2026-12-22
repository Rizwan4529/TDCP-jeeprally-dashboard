import type { Category } from "@/utils/constants";

export type TeamCategory = Category;

export type TeamMemberEmbed = {
  _id: string;
  name: string;
  email: string;
  contact_number: string;
  cnic: string;
  date_of_birth: string;
  occupation?: string | null;
  location?: string | null;
  profile_image?: string | null;
};

/** Embedded co-driver profile on a team (not a User account). */
export type CoDriverEmbed = {
  _id: string;
  name: string;
  email: string;
  contact_number: string;
  cnic: string;
  gender?: string | null;
  age?: string | number | null;
  address?: string | null;
  postal_address?: string | null;
  country?: string | null;
  ntn_number?: string | null;
  bank_account_type?: "iban" | "account_number" | null;
  bank_account_number?: string | null;
  /** Not returned by the backend yet. */
  account_title?: string | null;
  location?: string | null;
  license_number?: string | null;
  license_expiry?: string | null;
  date_of_birth?: string | null;
  occupation?: string | null;
  profile_image?: string | null;
  cnic_front_image?: string | null;
  cnic_back_image?: string | null;
  license_front_image?: string | null;
  license_back_image?: string | null;
};

/** Text fields for nested `co_driver` / flat add-later body. */
export type CoDriverDetailsPayload = {
  name: string;
  email: string;
  contact_number: string;
  cnic: string;
  gender?: string;
  age?: string | number;
  address?: string;
  postal_address?: string;
  country?: string;
  ntn_number?: string;
  bank_account_type?: "iban" | "account_number";
  bank_account_number?: string;
  account_title?: string;
  location?: string;
  license_number?: string;
  license_expiry?: string;
  date_of_birth?: string;
  occupation?: string;
};

export type Team = {
  _id: string;
  driver_id?: {
    _id: string;
    name: string;
    email: string;
    contact_number: string;
    occupation?: string | null;
    location?: string | null;
    address?: string | null;
    postal_address?: string | null;
    country?: string | null;
    ntn_number?: string | null;
    bank_account_type?: "iban" | "account_number" | null;
    bank_account_number?: string | null;
    account_title?: string | null;
    profile_image?: string | null;
    cnic_front_image?: string | null;
    cnic_back_image?: string | null;
    license_front_image?: string | null;
    license_back_image?: string | null;
    gender?: string | null;
    age?: string | number | null;
    cnic?: string | null;
    date_of_birth?: string | null;
    license_number?: string | null;
    license_expiry?: string | null;
  } | null;
  member_ids: TeamMemberEmbed[];
  navigator_id: TeamMemberEmbed | null;
  /**
   * First embedded co-driver id, or (legacy invite flow) a populated user/member.
   * Prefer `co_drivers[0]` via `coDriverFromTeam`.
   */
  co_driver_id?: TeamMemberEmbed | CoDriverEmbed | string | null;
  /** Embedded co-driver profiles added by the driver. */
  co_drivers?: CoDriverEmbed[];
  /** my-teams populates this with the event (`{ _id, name, … }`). */
  event_id?: string | { _id: string; name?: string } | null;
  /** Vehicle type key (my-teams returns e.g. "premium"), id, or populated type. */
  type?: string | { _id: string; name?: string } | null;
  team_name: string;
  /** Optional; no longer collected from the driver. */
  team_number?: string | null;
  category: TeamCategory;
  created_at?: string;
  updated_at?: string;
};

export type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T;
};

export type GetMyTeamsResponse = ApiResponse<Team[]>;

/** @deprecated Use GetMyTeamsResponse */
export type GetMyTeamResponse = GetMyTeamsResponse;

export type CreateTeamPayload = {
  team_name: string;
  // Team number is optional and no longer sent.
  team_number?: string;
  /** Category key (legacy) or the active rally's category id. */
  category: TeamCategory | string;
  /** Active rally type id. */
  type?: string;
  member_ids?: string[];
  navigator_id?: string;
  event_id?: string;
  /** Driver-added co-driver profile (embedded on the team). */
  co_driver?: CoDriverDetailsPayload;
  co_drivers?: CoDriverDetailsPayload[];
  // Invite-by-email flow paused for now.
  // co_driver_email?: string;
  // co_driver_id?: string;
};

// Invite-by-email flow paused for now.
// export type InviteCoDriverPayload =
//   | { co_driver_email: string; co_driver_id?: never }
//   | { co_driver_id: string; co_driver_email?: never };
// export type InviteCoDriverResponse = ApiResponse<unknown>;

export type UpdateTeamPayload = Partial<{
  team_name: string;
  team_number: string;
  category: TeamCategory | string;
  type: string;
  member_ids: string[];
  navigator_id: string | null;
  co_driver: CoDriverDetailsPayload;
  co_drivers: CoDriverDetailsPayload[];
}>;

export type UpsertTeamResponse = ApiResponse<Team>;

export type DeleteTeamResponse = ApiResponse<null>;
