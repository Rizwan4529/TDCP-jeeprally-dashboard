import * as React from "react";
import {
  useFormContext,
  useWatch,
  type Control,
  type FieldPath,
  type FieldValues,
  type PathValue,
} from "react-hook-form";

import { cn } from "@/lib/utils";
import {
  ACCOUNT_TITLE_MAX_LENGTH,
  BANK_ACCOUNT_TYPE_OPTIONS,
  COUNTRY_OPTIONS,
  sanitizeAccountTitle,
  sanitizeBankAccountNumber,
  sanitizeNtn,
  type BankAccountType,
  type ProfileExtrasValues,
} from "@/utils/profile-extras";
import { Input, RadioGroup, Select, Textarea } from "./FormCommon";
import { Typography } from "./Typography";

type ProfileExtrasFieldsProps<T extends FieldValues & ProfileExtrasValues> = {
  control: Control<T>;
  /** Classes for text inputs, textareas and the select trigger. */
  fieldClassName?: string;
  /** Lay country/NTN side by side on wider screens. */
  twoColumn?: boolean;
  /** "Co-driver's" etc. — prefixes the bank section hint. */
  subject?: string;
};

/**
 * Address, postal address, country, NTN and bank details (account title, IBAN
 * or account number). Field names match the API; use inside a `FormCommon` whose values
 * include `ProfileExtrasValues`.
 */
export function ProfileExtrasFields<
  T extends FieldValues & ProfileExtrasValues,
>({
  control,
  fieldClassName,
  twoColumn = true,
  subject = "Your",
}: ProfileExtrasFieldsProps<T>) {
  const { setValue, getValues, clearErrors } = useFormContext<T>();
  const name = (key: keyof ProfileExtrasValues) => key as FieldPath<T>;
  const bankType = useWatch({
    control,
    name: name("bank_account_type"),
  }) as BankAccountType;

  // An IBAN and an account number never share a valid value, so switching
  // type clears what was typed and any stale format error. Restoring saved
  // values (form.reset) keeps the number when it already fits the type.
  const previousType = React.useRef(bankType);
  React.useEffect(() => {
    if (previousType.current === bankType) return;
    previousType.current = bankType;
    const numberField = name("bank_account_number");
    const current = String(getValues(numberField) ?? "");
    if (sanitizeBankAccountNumber(current, bankType) !== current) {
      setValue(numberField, "" as PathValue<T, FieldPath<T>>);
    }
    clearErrors(numberField);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankType]);

  const isIban = bankType !== "account_number";

  return (
    <div className="space-y-4">
      <Textarea
        control={control}
        name={name("address")}
        label="Address"
        required
        rows={2}
        placeholder="House, street, city"
        className={fieldClassName}
      />
      <Textarea
        control={control}
        name={name("postal_address")}
        label="Postal address"
        rows={2}
        placeholder="Leave blank if same as address"
        className={fieldClassName}
      />
      <div className={cn("grid gap-4", twoColumn && "sm:grid-cols-2")}>
        <Select
          control={control}
          name={name("country")}
          label="Country"
          required
          placeholder="Select country"
          options={COUNTRY_OPTIONS}
          className={fieldClassName}
          contentClassName="max-h-72"
        />
        <Input
          control={control}
          name={name("ntn_number")}
          label="NTN number"
          required
          sanitize={sanitizeNtn}
          inputMode="numeric"
          placeholder="1234567-8"
          className={fieldClassName}
        />
      </div>

      <div className="space-y-3 rounded-md border border-[#E8E8E8] bg-[#F9FAFD] px-4 py-4">
        <div>
          <Typography
            variant="label"
            className="text-[13px] font-bold tracking-wide text-[#1F1838]"
          >
            Bank details
          </Typography>
          <Typography variant="body-sm" className="mt-1 text-[#6B7890]">
            {subject} IBAN or bank account number.
          </Typography>
        </div>
        <Input
          control={control}
          name={name("account_title")}
          label="Account title"
          sanitize={sanitizeAccountTitle}
          maxLength={ACCOUNT_TITLE_MAX_LENGTH}
          autoComplete="off"
          placeholder="Name on the account, e.g. Muhammad Ali"
          className={fieldClassName}
        />
        <RadioGroup
          control={control}
          name={name("bank_account_type")}
          options={BANK_ACCOUNT_TYPE_OPTIONS}
          className="flex flex-wrap gap-6"
        />
        <Input
          control={control}
          name={name("bank_account_number")}
          label={isIban ? "IBAN" : "Account number"}
          required
          sanitize={(value) => sanitizeBankAccountNumber(value, bankType)}
          inputMode={isIban ? "text" : "numeric"}
          autoCapitalize={isIban ? "characters" : undefined}
          placeholder={isIban ? "PK36SCBL0000001123456702" : "Account number"}
          className={fieldClassName}
        />
      </div>
    </div>
  );
}
