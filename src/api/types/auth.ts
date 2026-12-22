/** Key/value pairs sent as multipart form fields to `/auth/register`. */
export type RegisterPayload = Record<string, string | File | undefined>

/** @deprecated Use RegisterPayload */
export type RegisterRequest = RegisterPayload

/** Partial body for PUT /auth/me — only include fields being changed. */
export type UpdateProfilePayload = {
  name?: string
  gender?: string
  age?: string
  address?: string
  /** "" clears it (backend stores null). */
  postal_address?: string
  country?: string
  ntn_number?: string
  bank_account_type?: "iban" | "account_number"
  bank_account_number?: string
  /** Not stored by the backend yet; "" clears it. */
  account_title?: string
  location?: string
  contact_number?: string
  license_number?: string
  license_expiry?: string
  cnic?: string
  date_of_birth?: string
  occupation?: string
  profile_image?: File
  cnic_front_image?: File
  cnic_back_image?: File
  license_front_image?: File
  license_back_image?: File
}

export type UpdateProfileResponse = {
  success: boolean
  message: string
  data?: LoginUser | { user: LoginUser }
}

/** @deprecated Use UpdateProfileResponse */
export type RegisterResponse = unknown

export type LoginRequest = {
  email: string
  password: string
}

/**
 * User object returned on login (`data.user`) and kept in session storage.
 * Dates may be full ISO strings (e.g. `2013-05-21T00:00:00.000Z`).
 */
export type LoginUser = {
  _id: string
  name: string
  email: string
  gender: string
  /** API may send a number; forms use strings. */
  age: number | string
  address: string
  postal_address?: string | null
  country?: string | null
  ntn_number?: string | null
  bank_account_type?: "iban" | "account_number" | null
  bank_account_number?: string | null
  /** Not returned by the backend yet. */
  account_title?: string | null
  location?: string | null
  contact_number: string
  cnic: string
  license_number: string
  license_expiry: string
  date_of_birth: string
  occupation: string
  profile_image: string | null
  cnic_front_image?: string | null
  cnic_back_image?: string | null
  license_front_image?: string | null
  license_back_image?: string | null
  role: string
  is_verified: boolean
  created_at: string
  updated_at: string
  __v: number
}

export type LoginData = {
  accessToken: string
  user: LoginUser
}

export type LoginResponse = {
  success: boolean
  message: string
  data: LoginData
}

export type ForgotPasswordRequest = {
  email: string
}

export type ForgotPasswordResponse = {
  success: boolean
  message: string
  data?: {
    message?: string
  }
}

export type ResetPasswordRequest = {
  token: string
  password: string
}

export type ResetPasswordResponse = {
  success: boolean
  message: string
  data?: {
    message?: string
  }
}
