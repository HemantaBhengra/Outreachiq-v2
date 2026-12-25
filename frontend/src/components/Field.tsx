import { type ComponentProps, useId } from "react";

export const inputClass =
  "w-full rounded-sm border border-line-strong bg-white px-3 py-2 text-sm aria-invalid:border-seal";

type FieldProps = { label: string; error?: string; hint?: string } & (
  | ({ multiline?: false } & ComponentProps<"input">)
  | ({ multiline: true } & ComponentProps<"textarea">)
);

interface SelectFieldProps extends ComponentProps<"select"> {
  label: string;
}

export function SelectField({ label, ...props }: SelectFieldProps) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <select {...props} id={id} className={inputClass} />
    </div>
  );
}

/** A labelled input. The hint and error are linked to it for screen readers. */
export function Field({ label, error, hint, ...props }: FieldProps) {
  const id = useId();
  const shared = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error || hint ? `${id}-note` : undefined,
    className: inputClass,
  };
  const { multiline, ...rest } = props;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {multiline ? (
        <textarea
          rows={14}
          {...(rest as ComponentProps<"textarea">)}
          {...shared}
          className={`${inputClass} font-serif leading-7`}
        />
      ) : (
        <input {...(rest as ComponentProps<"input">)} {...shared} />
      )}
      {(error || hint) && (
        <p id={`${id}-note`} className={`text-sm ${error ? "text-seal" : "text-ink-soft"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
