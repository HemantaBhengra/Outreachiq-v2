import { type ComponentProps, useId } from "react";
import { InputBase } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Select, SelectItem } from "@/components/base/select/select";
import { TextareaBase } from "@/components/base/textarea/textarea";
import { cx } from "@/utils/cx";

/** BoardUI's fields have no edge. This one keeps them easy to find on white. */
export const fieldShell = (invalid: boolean) =>
  cx(
    "bg-background-primary-default ring-1 ring-field focus-within:ring-2 focus-within:ring-accent-500",
    invalid && "ring-text-error-primary focus-within:ring-text-error-primary"
  );

/** React Aria needs an ID that is not empty. */
const NOTHING = "(nothing)";

interface SelectFieldProps {
  label: string;
  /** An empty string is a valid choice, such as "Everyone". */
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
  disabled?: boolean;
  className?: string;
}

export const SelectField = ({ label, value, onChange, options, disabled, className }: SelectFieldProps) => (
  <Select
    label={label}
    selectedKey={value || NOTHING}
    onSelectionChange={(key) => onChange(key === NOTHING ? "" : String(key))}
    isDisabled={disabled}
    className={cx("w-full", className)}
    triggerClassName="h-9 border-field"
    popoverClassName="max-w-[calc(100vw-2rem)]"
  >
    {options.map((option) => (
      <SelectItem key={option.value} id={option.value || NOTHING} textValue={option.label} isDisabled={option.disabled}>
        <span className="truncate">{option.label}</span>
      </SelectItem>
    ))}
  </Select>
);

export const FieldNote = ({ id, error, hint }: { id: string; error?: string; hint?: string }) =>
  error || hint ? (
    <p id={id} className={cx("text-body-2-regular", error ? "text-text-error-primary" : "text-text-secondary")}>
      {error ?? hint}
    </p>
  ) : null;

type FieldProps = { label: string; error?: string; hint?: string } & (
  | ({ multiline?: false } & Omit<ComponentProps<"input">, "size">)
  | ({ multiline: true } & ComponentProps<"textarea">)
);

/** A labelled input. The hint and error are linked to it for screen readers. */
export function Field({ label, error, hint, ...props }: FieldProps) {
  const id = useId();
  const shared = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error || hint ? `${id}-note` : undefined,
    fieldClassName: fieldShell(!!error),
  };
  const { multiline, ...rest } = props;
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <TextareaBase rows={14} {...(rest as ComponentProps<"textarea">)} {...shared} />
      ) : (
        <InputBase {...(rest as Omit<ComponentProps<"input">, "size">)} {...shared} />
      )}
      <FieldNote id={`${id}-note`} error={error} hint={hint} />
    </div>
  );
}
