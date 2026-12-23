import { getCountries } from "libphonenumber-js";
import { z } from "zod";

/**
 * Address, country, NTN and bank details collected for a driver (signup,
 * profile edit) and a co-driver (team create / add co-driver). Backend:
 * `readProfileExtras` — every field is optional there, but the portal requires
 * all except postal address, NTN and account title. Bank type defaults to IBAN.
 * `account_title` isn't stored by the backend yet; it is sent anyway.
 */

export const BANK_ACCOUNT_TYPES = ["iban", "account_number"] as const;
export type BankAccountType = (typeof BANK_ACCOUNT_TYPES)[number];
export const DEFAULT_BANK_ACCOUNT_TYPE: BankAccountType = "iban";

export const BANK_ACCOUNT_TYPE_OPTIONS = [
  { label: "IBAN", value: "iban" },
  { label: "Account number", value: "account_number" },
] satisfies Array<{ label: string; value: BankAccountType }>;

export const DEFAULT_COUNTRY = "Pakistan";

/** Every country by English name, Pakistan first, the rest A–Z. */
export const COUNTRY_OPTIONS: Array<{ label: string; value: string }> = (() => {
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  const unique = new Set<string>();
  for (const code of getCountries()) {
    const name = names.of(code);
    if (name && name !== code) unique.add(name);
  }
  unique.delete(DEFAULT_COUNTRY);
  const rest = [...unique].sort((a, b) => a.localeCompare(b));
  return [DEFAULT_COUNTRY, ...rest].map((name) => ({ label: name, value: name }));
})();

const NTN_MAX_LENGTH = 15;
const IBAN_MAX_LENGTH = 34;
const ACCOUNT_NUMBER_MAX_LENGTH = 24;
export const ACCOUNT_TITLE_MAX_LENGTH = 100;

/** NTN keeps digits and one dash (e.g. 1234567-8). */
export function sanitizeNtn(value: string): string {
  return value.replace(/[^\d-]/g, "").slice(0, NTN_MAX_LENGTH);
}

/** IBAN: upper-case letters and digits, no spaces. */
export function sanitizeIban(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, IBAN_MAX_LENGTH);
}

/** Account number: digits only. */
export function sanitizeAccountNumber(value: string): string {
  return value.replace(/\D/g, "").slice(0, ACCOUNT_NUMBER_MAX_LENGTH);
}

/** Account title: a name, so no line breaks and no runs of spaces. */
export function sanitizeAccountTitle(value: string): string {
  return value
    .replace(/[\r\n\t]/g, " ")
    .replace(/ {2,}/g, " ")
    .replace(/^ +/, "")
    .slice(0, ACCOUNT_TITLE_MAX_LENGTH);
}

export function bankAccountTypeLabel(
  type: BankAccountType | string | null | undefined,
): string {
  return type === "account_number" ? "Account number" : "IBAN";
}

export function sanitizeBankAccountNumber(
  value: string,
  type: BankAccountType,
): string {
  return type === "iban" ? sanitizeIban(value) : sanitizeAccountNumber(value);
}

/** NTN: old 7+1 digit format (1234567-8) or a 13-digit CNIC-based NTN. */
export function isValidNtn(value: string): boolean {
  return /^(\d{7}-?\d|\d{13})$/.test(value.trim());
}

/** ISO 13616 structure + mod-97 checksum. */
export function isValidIban(value: string): boolean {
  const iban = value.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  if (iban.startsWith("PK") && iban.length !== 24) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const digits = /\d/.test(char) ? char : String(char.charCodeAt(0) - 55);
    for (const digit of digits) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1;
}

export function isValidAccountNumber(value: string): boolean {
  return /^\d{6,24}$/.test(value.trim());
}

/** Account holder's name as the bank has it, e.g. "Muhammad Rizwan". */
export function isValidAccountTitle(value: string): boolean {
  const title = value.trim();
  return (
    title.length >= 2 &&
    title.length <= ACCOUNT_TITLE_MAX_LENGTH &&
    /\p{L}/u.test(title)
  );
}

export const NTN_MESSAGE = "Enter NTN as 1234567-8 or a 13-digit number";
export const IBAN_MESSAGE = "Enter a valid IBAN (e.g. PK36SCBL0000001123456702)";
export const ACCOUNT_NUMBER_MESSAGE = "Account number must be 6–24 digits";
export const ACCOUNT_TITLE_MESSAGE =
  "Enter the account holder's name (at least 2 characters)";

/** Shape spread into the signup and co-driver zod objects. */
export const profileExtrasShape = {
  address: z.string().trim().min(1, "Enter address"),
  postal_address: z.string().trim(),
  country: z.string().trim().min(1, "Select country"),
  // Optional; checked only when filled in.
  ntn_number: z
    .string()
    .trim()
    .refine((v) => v === "" || isValidNtn(v), NTN_MESSAGE),
  bank_account_type: z.enum(BANK_ACCOUNT_TYPES),
  bank_account_number: z
    .string()
    .trim()
    .min(1, "Enter IBAN or account number"),
  // Optional until the backend stores it.
  account_title: z
    .string()
    .trim()
    .refine((v) => v === "" || isValidAccountTitle(v), ACCOUNT_TITLE_MESSAGE),
};

export type ProfileExtrasValues = {
  address: string;
  postal_address: string;
  country: string;
  ntn_number: string;
  bank_account_type: BankAccountType;
  bank_account_number: string;
  account_title: string;
};

export const emptyProfileExtrasValues: ProfileExtrasValues = {
  address: "",
  postal_address: "",
  country: DEFAULT_COUNTRY,
  ntn_number: "",
  bank_account_type: DEFAULT_BANK_ACCOUNT_TYPE,
  bank_account_number: "",
  account_title: "",
};

/** Form values from a saved driver / co-driver (blank where not set yet). */
export function profileExtrasFromRecord(
  record: Partial<Record<keyof ProfileExtrasValues, string | null>> | null | undefined,
): ProfileExtrasValues {
  const type =
    record?.bank_account_type === "account_number" ? "account_number" : "iban";
  return {
    address: record?.address ?? "",
    postal_address: record?.postal_address ?? "",
    country: record?.country || DEFAULT_COUNTRY,
    ntn_number: record?.ntn_number ?? "",
    bank_account_type: type,
    bank_account_number: record?.bank_account_number ?? "",
    account_title: record?.account_title ?? "",
  };
}

/**
 * The bank number's format depends on the chosen type; add with `superRefine`.
 * (Emptiness is caught on the field itself, so it shows with the other errors.)
 */
export function refineBankAccountNumber(
  values: Pick<ProfileExtrasValues, "bank_account_type" | "bank_account_number">,
  ctx: z.RefinementCtx,
) {
  const number = values.bank_account_number.trim();
  if (number === "") return;
  const valid =
    values.bank_account_type === "iban"
      ? isValidIban(number)
      : isValidAccountNumber(number);
  if (!valid) {
    ctx.addIssue({
      code: "custom",
      path: ["bank_account_number"],
      message:
        values.bank_account_type === "iban" ? IBAN_MESSAGE : ACCOUNT_NUMBER_MESSAGE,
    });
  }
}

/**
 * API fields. A blank postal address, NTN or account title is left out (the
 * backend stores null).
 */
export type ProfileExtrasPayload = {
  address: string;
  postal_address?: string;
  country: string;
  ntn_number?: string;
  bank_account_type: BankAccountType;
  bank_account_number: string;
  account_title?: string;
};

export const PROFILE_EXTRAS_KEYS = [
  "address",
  "postal_address",
  "country",
  "ntn_number",
  "bank_account_type",
  "bank_account_number",
  "account_title",
] as const satisfies ReadonlyArray<keyof ProfileExtrasValues>;

export function toProfileExtrasPayload(
  values: ProfileExtrasValues,
): ProfileExtrasPayload {
  const payload: ProfileExtrasPayload = {
    address: values.address.trim(),
    country: values.country.trim(),
    bank_account_type: values.bank_account_type,
    bank_account_number: sanitizeBankAccountNumber(
      values.bank_account_number.trim(),
      values.bank_account_type,
    ),
  };
  const postal = values.postal_address.trim();
  if (postal) payload.postal_address = postal;
  const ntn = values.ntn_number.trim();
  if (ntn) payload.ntn_number = ntn;
  const title = values.account_title.trim();
  if (title) payload.account_title = title;
  return payload;
}
