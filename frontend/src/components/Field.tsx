import { type ComponentProps, useId } from "react";

export const inputClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm aria-invalid:border-red-600";

type FieldProps = { label: string; error?: string; hint?: string } & (
  | ({ multiline?: false } & ComponentProps<"input">)
  | ({ multiline: true } & ComponentProps<"textarea">)
);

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
        <textarea rows={10} {...(rest as ComponentProps<"textarea">)} {...shared} />
      ) : (
        <input {...(rest as ComponentProps<"input">)} {...shared} />
      )}
      {(error || hint) && (
        <p id={`${id}-note`} className={`text-sm ${error ? "text-red-700" : "text-slate-600"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
