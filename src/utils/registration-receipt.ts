import type {
  DriverRegistration,
  RegistrationEvent,
  RegistrationPerson,
  RegistrationTeam,
  RegistrationVehicle,
} from "@/api/types/registrations";
import { CATEGORY_LABELS, type Category } from "@/utils/constants";
import { formatRallyAmount } from "@/utils/rally-pricing";
import { consentHtmlToBlocks, type ConsentBlock } from "@/utils/consent-html";
import { formatRegistrationStatus } from "@/utils/registration-entries";
import { toPublicFileUrl } from "@/utils/helpers";

/**
 * Registration receipt content shared by the success page and the PDF.
 * Database ids and created/updated timestamps are intentionally left out.
 */
export type ReceiptRow = { label: string; value: string };

/**
 * An image on the receipt. `src` starts as the uploaded file's URL (null when
 * nothing was uploaded); the PDF download swaps it for embedded image data and
 * sets `unavailable` when the file could not be loaded.
 */
export type ReceiptImage = { label: string; src: string | null; unavailable?: boolean };

/** One person in the Team card (driver, co-driver, roster users). */
export type ReceiptPerson = {
  heading: string;
  name: string;
  rows: ReceiptRow[];
  photo: ReceiptImage;
  /** CNIC/passport and license images; empty for roster users. */
  documents: ReceiptImage[];
};

export type ReceiptPaymentTone = "paid" | "unpaid" | "free" | "unknown";

export type RegistrationReceipt = {
  rallyName: string;
  issuedOn: string;
  registrationStatus: string;
  /** "Individual" / "Sponsored", or null when not recorded. */
  entryModeLabel: string | null;
  /** Rally type and category shown in the receipt summary. */
  typeLabel: string;
  categoryLabel: string;
  payment: {
    tone: ReceiptPaymentTone;
    statusLabel: string;
    amountLabel: string;
    rows: ReceiptRow[];
  };
  rallyDetails: ReceiptRow[];
  team: { name: string; people: ReceiptPerson[] };
  vehicle: ReceiptRow[];
  otherInfo: ReceiptRow[];
  consent: {
    blocks: ConsentBlock[];
    acceptance: string;
    acceptedOn: string;
  };
  /** Signature lines at the end of the PDF: driver, then co-driver when there is one. */
  signatories: { label: string; name: string }[];
};

const EMPTY = "—";

function text(value: unknown): string {
  if (value === undefined || value === null) return EMPTY;
  const s = String(value).trim();
  return s === "" ? EMPTY : s;
}

function capitalize(value: unknown): string {
  const s = text(value);
  return s === EMPTY ? s : s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatReceiptDate(iso: string | null | undefined): string {
  if (!iso) return EMPTY;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return text(iso);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return EMPTY;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return text(iso);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function dateRange(start?: string | null, end?: string | null): string {
  const from = formatReceiptDate(start);
  const to = formatReceiptDate(end);
  if (from === EMPTY && to === EMPTY) return EMPTY;
  if (to === EMPTY || from === to) return from;
  return `${from} – ${to}`;
}

function refObject<T extends object>(value: T | string | null | undefined): T | null {
  return value && typeof value === "object" ? value : null;
}

function refName(
  value: { name?: string; title?: string; key?: string } | string | null | undefined,
): string {
  const obj = refObject(value);
  if (!obj) return EMPTY;
  return text(obj.name ?? obj.title ?? obj.key);
}

function fileUrl(path: string | null | undefined): string | null {
  const value = path?.trim();
  if (!value) return null;
  // Already absolute (or embedded data): use as is.
  if (/^(https?:|data:|blob:)/i.test(value)) return value;
  return toPublicFileUrl(value);
}

function personPhoto(person: RegistrationPerson): ReceiptImage {
  return { label: "Photo", src: fileUrl(person.profile_image) };
}

/** Identity card / passport and license images, front and back. */
function personDocuments(person: RegistrationPerson): ReceiptImage[] {
  return [
    {
      label: "CNIC/Passport (front)",
      src: fileUrl(person.cnic_front_image ?? person.cnic_image),
    },
    { label: "CNIC/Passport (back)", src: fileUrl(person.cnic_back_image) },
    {
      label: "License (front)",
      src: fileUrl(person.license_front_image ?? person.license_image),
    },
    { label: "License (back)", src: fileUrl(person.license_back_image) },
  ];
}

/** "Account number", or "Account number (IBAN)" when the number is an IBAN. */
function bankNumberLabel(type: string | null | undefined, number: string | null | undefined) {
  if (!number?.trim()) return "Account number";
  return type === "account_number" ? "Account number" : "Account number (IBAN)";
}

/**
 * Profile fields shown for the driver, co-driver and roster users.
 * `bankDetails` (driver / co-driver) always adds country, postal address,
 * account title, account number and NTN.
 */
function personRows(person: RegistrationPerson, bankDetails = false): ReceiptRow[] {
  const rows: ReceiptRow[] = [
    { label: "Email", value: text(person.email) },
    { label: "Contact no.", value: text(person.contact_number) },
    { label: "CNIC/Passport", value: text(person.cnic) },
    { label: "Date of birth", value: formatReceiptDate(person.date_of_birth) },
  ];
  if (person.gender !== undefined) {
    rows.push({ label: "Gender", value: capitalize(person.gender) });
  }
  if (person.age !== undefined) {
    rows.push({ label: "Age", value: text(person.age) });
  }
  rows.push({ label: "Occupation", value: text(person.occupation) });
  if (bankDetails) {
    // Driver and co-driver: always listed ("—" when not provided), ordered so
    // address/postal address and account title/number sit side by side.
    rows.push({ label: "Country", value: text(person.country) });
    rows.push({ label: "Address", value: text(person.address) });
    rows.push({
      label: "Postal address",
      value: person.postal_address?.trim() || "Same as address",
    });
    rows.push({ label: "Account title", value: text(person.account_title) });
    rows.push({
      label: bankNumberLabel(person.bank_account_type, person.bank_account_number),
      value: text(person.bank_account_number),
    });
    rows.push({ label: "NTN no.", value: text(person.ntn_number) });
  } else if (person.address !== undefined) {
    rows.push({ label: "Address", value: text(person.address) });
  }
  if (person.location) {
    rows.push({ label: "Location", value: text(person.location) });
  }
  if (person.license_number !== undefined) {
    rows.push({ label: "License no.", value: text(person.license_number) });
  }
  if (person.license_expiry !== undefined) {
    rows.push({
      label: "License expiry",
      value: formatReceiptDate(person.license_expiry),
    });
  }
  return rows;
}

function vehicleRows(vehicle: RegistrationVehicle | null): ReceiptRow[] {
  if (!vehicle) return [{ label: "Vehicle", value: EMPTY }];
  const rows: ReceiptRow[] = [
    { label: "Make", value: text(vehicle.model) },
    { label: "Reg no.", value: text(vehicle.engine) },
    {
      label: "Engine capacity",
      value: vehicle.power != null ? `${vehicle.power} cc` : EMPTY,
    },
    { label: "Vehicle type", value: capitalize(vehicle.engineType) },
    {
      label: "Turbo charged",
      value:
        vehicle.turboCharge === true
          ? "Yes"
          : vehicle.turboCharge === false
            ? "No"
            : EMPTY,
    },
    {
      label: "Desired rally no.",
      value: text(vehicle.desiredRallyNumber),
    },
    { label: "Type", value: refName(vehicle.typeId) },
    { label: "Category", value: refName(vehicle.category_id) },
  ];
  // Optional build details, only when recorded.
  if (vehicle.frame) rows.push({ label: "Frame / build", value: text(vehicle.frame) });
  if (vehicle.class) rows.push({ label: "Class", value: text(vehicle.class) });
  if (vehicle.weight != null) rows.push({ label: "Weight", value: `${vehicle.weight} kg` });
  if (vehicle.length != null) rows.push({ label: "Length", value: `${vehicle.length} m` });
  if (vehicle.tank_capacity != null) {
    rows.push({ label: "Tank capacity", value: `${vehicle.tank_capacity} L` });
  }
  return rows;
}

function categoryLabel(registration: DriverRegistration, team: RegistrationTeam | null) {
  const category = refObject(registration.category_id);
  if (category?.title) return category.title;
  const key = category?.key ?? team?.category;
  return key ? (CATEGORY_LABELS[key as Category] ?? key) : EMPTY;
}

const ENTRY_MODE_LABELS: Record<string, string> = {
  individual: "Individual",
  sponsor: "Sponsored",
};

/** Same wording as the consent checkbox on the registration form. */
const CONSENT_ACCEPTANCE =
  "I have read and agree to the undertaking above for this category.";

export function buildRegistrationReceipt(
  registration: DriverRegistration,
): RegistrationReceipt {
  const event = refObject<RegistrationEvent>(registration.event_id);
  const team = refObject<RegistrationTeam>(registration.team_id);
  const vehicle = refObject<RegistrationVehicle>(registration.vehicle_id);
  const category = refObject(registration.category_id);
  const payment = registration.payment ?? null;

  const entryModeLabel = payment?.entry_mode
    ? (ENTRY_MODE_LABELS[payment.entry_mode] ?? capitalize(payment.entry_mode))
    : null;

  const paymentTone: ReceiptPaymentTone = !payment
    ? "unknown"
    : payment.status === "paid"
      ? "paid"
      : payment.status === "unpaid"
        ? "unpaid"
        : "free";

  const paymentRows: ReceiptRow[] = [
    {
      label: "Payment status",
      value:
        paymentTone === "paid"
          ? "Paid"
          : paymentTone === "unpaid"
            ? "Unpaid (payment pending)"
            : paymentTone === "free"
              ? "No fee (free entry)"
              : "Not recorded",
    },
    {
      label: "Amount",
      value: payment ? formatRallyAmount(payment.amount) : EMPTY,
    },
    { label: "Order ID", value: text(payment?.order_id) },
    { label: "Transaction ID", value: text(payment?.transaction_id) },
    { label: "Paid on", value: formatDateTime(payment?.paid_at) },
  ];

  const typeLabel = refName(registration.type_id);
  const rallyCategory = categoryLabel(registration, team);

  const rallyDetails: ReceiptRow[] = [
    { label: "Rally name", value: text(event?.name) },
    { label: "Location", value: text(event?.location) },
    {
      label: "Rally date",
      value: dateRange(event?.rally_start_date, event?.rally_end_date),
    },
    { label: "Registered on", value: formatReceiptDate(registration.registered_at) },
    { label: "Rally type", value: typeLabel },
    { label: "Category", value: rallyCategory },
    { label: "Registered as", value: entryModeLabel ?? EMPTY },
  ];

  // Team card: driver, co-driver, then roster users numbered after them.
  const people: ReceiptPerson[] = [];
  const driver = refObject<RegistrationPerson>(team?.driver_id ?? null);
  if (driver) {
    people.push({
      heading: "Driver Details",
      name: text(driver.name),
      rows: personRows(driver, true),
      photo: personPhoto(driver),
      documents: personDocuments(driver),
    });
  }

  // Co-driver: embedded profile, else a legacy roster navigator.
  const legacyNavigator = refObject<RegistrationPerson>(team?.navigator_id ?? null);
  const coDriver = team?.co_drivers?.[0] ?? legacyNavigator;
  if (coDriver) {
    people.push({
      heading: "Co-Driver/Navigator Details",
      name: text(coDriver.name),
      rows: personRows(coDriver, true),
      photo: personPhoto(coDriver),
      documents: personDocuments(coDriver),
    });
  }

  const members = (team?.member_ids ?? []).filter(
    (m) => !legacyNavigator || m._id !== legacyNavigator._id,
  );
  // Driver is member 1 and the co-driver member 2, so users continue from there.
  const firstMemberNumber = 1 + (driver ? 1 : 0) + (coDriver ? 1 : 0);
  members.forEach((member, index) => {
    people.push({
      heading: `Team member ${firstMemberNumber + index}`,
      name: text(member.name),
      rows: personRows(member),
      photo: personPhoto(member),
      documents: [],
    });
  });

  return {
    rallyName: text(event?.name),
    issuedOn: formatDateTime(new Date().toISOString()),
    registrationStatus: formatRegistrationStatus(registration.status),
    entryModeLabel,
    typeLabel,
    categoryLabel: rallyCategory,
    payment: {
      tone: paymentTone,
      statusLabel:
        paymentTone === "paid"
          ? "Paid"
          : paymentTone === "unpaid"
            ? "Unpaid"
            : paymentTone === "free"
              ? "Free entry"
              : "Payment not recorded",
      amountLabel: payment ? formatRallyAmount(payment.amount) : EMPTY,
      rows: paymentRows,
    },
    rallyDetails,
    team: {
      name: team?.is_solo ? "Solo entry (driver only)" : text(team?.team_name),
      people,
    },
    vehicle: vehicleRows(vehicle),
    otherInfo: [
      {
        label: "Emergency contact name",
        value: text(registration.emergency_contact_person),
      },
      {
        label: "Emergency contact no.",
        value: text(registration.emergency_contact_number),
      },
      {
        label: "I am participating 1st time/ no. of time",
        value: text(registration.participation_remarks),
      },
    ],
    signatories: [
      { label: "Driver Signature", name: driver ? text(driver.name) : EMPTY },
      ...(coDriver
        ? [{ label: "Co-Driver Signature", name: text(coDriver.name) }]
        : []),
    ],
    // Submitting a registration requires ticking the category undertaking.
    consent: {
      blocks: consentHtmlToBlocks(
        category && "consent" in category ? category.consent : null,
      ),
      acceptance: CONSENT_ACCEPTANCE,
      acceptedOn: formatDateTime(registration.registered_at),
    },
  };
}

export function receiptFileName(receipt: RegistrationReceipt): string {
  const slug = receipt.rallyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const date = new Date().toISOString().slice(0, 10);
  return `registration-receipt-${slug || "rally"}-${date}.pdf`;
}
