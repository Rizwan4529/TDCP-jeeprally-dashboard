import { z } from "zod";

/**
 * Identity number for drivers, co-drivers and users: a Pakistani CNIC or, for
 * foreign participants, a passport number. Both are stored in the `cnic` field.
 */

/** A CNIC is exactly 13 digits — no dashes, no more, no less. */
export const CNIC_LENGTH = 13;
/** Longest value the field takes (a CNIC; passports are 6–12 characters). */
export const ID_NUMBER_MAX_LENGTH = CNIC_LENGTH;

export const ID_NUMBER_LABEL = "CNIC/Passport";
export const ID_NUMBER_PLACEHOLDER = "13-digit CNIC or passport number";

export type IdNumberType = "cnic" | "passport";

/**
 * For `onChange` of every CNIC/passport input: drops spaces, dashes and other
 * symbols, upper-cases letters, and stops at 13 characters.
 */
export function sanitizeCnic(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, ID_NUMBER_MAX_LENGTH);
}

export function isValidCnic(value?: string | null): boolean {
  return /^\d{13}$/.test(String(value ?? "").trim());
}

/**
 * 6–12 letters/digits with at least one letter, so a mistyped CNIC (all
 * digits, wrong length) is not mistaken for a passport.
 */
export function isValidPassport(value?: string | null): boolean {
  return /^(?=.*[A-Z])[A-Z0-9]{6,12}$/.test(String(value ?? "").trim());
}

export function isValidIdNumber(value?: string | null): boolean {
  return isValidCnic(value) || isValidPassport(value);
}

/** 13 digits is a CNIC; anything else valid is a passport number. */
export function getIdNumberType(value?: string | null): IdNumberType {
  return isValidCnic(value) ? "cnic" : "passport";
}

export const CNIC_MESSAGE =
  "Enter a 13-digit CNIC or a passport number (6–12 letters/digits)";

export const cnicSchema = z
  .string()
  .trim()
  .min(1, "CNIC/Passport is required")
  .refine((value) => value === "" || isValidIdNumber(value), CNIC_MESSAGE);
