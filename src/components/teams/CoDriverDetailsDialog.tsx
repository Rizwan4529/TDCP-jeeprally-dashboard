import type { ReactNode } from "react";
import { ImageOffIcon } from "lucide-react";

import type { CoDriverEmbed, TeamMemberEmbed } from "@/api/types/teams";
import { DialogCommon } from "@/components/common/DialogCommon";
import { Typography } from "@/components/common/Typography";
import { CO_DRIVER_IMAGE_FIELDS } from "@/utils/co-driver-form";
import { toDateOnlyInputValue, toPublicFileUrl } from "@/utils/helpers";
import { bankAccountTypeLabel } from "@/utils/profile-extras";

type CoDriverRecord = Partial<CoDriverEmbed> & TeamMemberEmbed;

type CoDriverDetailsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamName?: string;
  coDriver: CoDriverEmbed | TeamMemberEmbed | null;
};

function show(value: string | number | null | undefined): string {
  if (value == null) return "—";
  const text = String(value).trim();
  return text === "" ? "—" : text;
}

function showDate(value: string | null | undefined): string {
  return toDateOnlyInputValue(value) || show(value);
}

function capitalize(value: string | null | undefined): string {
  const text = show(value);
  return text === "—" ? text : text.charAt(0).toUpperCase() + text.slice(1);
}

/** Read-only view of a team's co-driver, including address, NTN and bank details. */
export function CoDriverDetailsDialog({
  open,
  onOpenChange,
  teamName,
  coDriver,
}: CoDriverDetailsDialogProps) {
  const record = coDriver as CoDriverRecord | null;
  const bankLabel = bankAccountTypeLabel(record?.bank_account_type);

  return (
    <DialogCommon
      open={open}
      onOpenChange={onOpenChange}
      headerTitle="Co-driver details"
      headerDescription={teamName ? `Team: ${teamName}` : undefined}
      className="sm:max-w-[640px]"
    >
      {!record ? (
        <Typography variant="body-sm" className="text-[#6B7890]">
          No co-driver on this team yet.
        </Typography>
      ) : (
        <div className="space-y-5 text-[14px]">
          <Section title="Personal">
            <Row label="Full name">{show(record.name)}</Row>
            <Row label="Email">{show(record.email)}</Row>
            <Row label="Contact number">{show(record.contact_number)}</Row>
            <Row label="CNIC/Passport">{show(record.cnic)}</Row>
            <Row label="Gender">{capitalize(record.gender)}</Row>
            <Row label="Date of birth">{showDate(record.date_of_birth)}</Row>
            <Row label="License number">{show(record.license_number)}</Row>
            <Row label="License expiry">{showDate(record.license_expiry)}</Row>
          </Section>

          <Section title="Address & tax">
            <Row label="Address">{show(record.address)}</Row>
            <Row label="Postal address">
              {record.postal_address?.trim() || "Same as address"}
            </Row>
            <Row label="Country">{show(record.country)}</Row>
            <Row label="NTN number">{show(record.ntn_number)}</Row>
          </Section>

          <Section title="Bank details">
            <Row label="Account title">{show(record.account_title)}</Row>
            <Row label="Account type">{bankLabel}</Row>
            <Row label={bankLabel}>{show(record.bank_account_number)}</Row>
          </Section>

          <Section title="Documents">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {CO_DRIVER_IMAGE_FIELDS.map(({ key, label }) => {
                const src = toPublicFileUrl(record[key] ?? null);
                return (
                  <div key={key} className="space-y-1.5">
                    <Typography
                      as="p"
                      variant="caption"
                      className="text-[#6B7890]"
                    >
                      {label}
                    </Typography>
                    {src ? (
                      <a
                        href={src}
                        target="_blank"
                        rel="noreferrer"
                        className="block aspect-[4/3] overflow-hidden rounded-md border border-[#E8E8E8] bg-[#FBFBFD]"
                      >
                        <img
                          src={src}
                          alt={label}
                          className="size-full object-cover"
                        />
                      </a>
                    ) : (
                      <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-md border border-dashed border-[#E8E8E8] bg-[#FBFBFD] text-[#9AA4B8]">
                        <ImageOffIcon className="size-5" />
                        <span className="text-[11px] font-medium">
                          Not uploaded
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Section>
        </div>
      )}
    </DialogCommon>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-md border border-[#E8E8E8] px-4 py-4">
      <Typography
        as="h4"
        variant="label"
        className="text-[12px] font-bold tracking-wide text-[#1F1838] uppercase"
      >
        {title}
      </Typography>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[150px_1fr] sm:gap-3">
      <Typography
        as="span"
        variant="label"
        className="text-[12px] tracking-wide text-[#8A95B5] uppercase"
      >
        {label}
      </Typography>
      <div className="min-w-0 break-words text-[#1F1838]">{children}</div>
    </div>
  );
}
