import type { ButtonHTMLAttributes } from "react";

const base =
  "inline-flex items-center justify-center gap-2 rounded-sm px-4 py-2 text-sm font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50";
const variants = {
  primary: "bg-green text-white hover:bg-green-dark",
  secondary: "border border-line-strong bg-white text-ink hover:bg-desk",
  danger: "bg-seal text-white hover:bg-seal-dark",
  /** For actions repeated in every table row. */
  quiet: "-my-2 last:-mr-4 text-green underline decoration-line-strong underline-offset-3 hover:decoration-green",
  /** On the dark green menu. */
  inverse: "border border-white/40 text-white outline-white hover:bg-white/10",
};

/** For links that look like buttons. */
export const buttonClass = (variant: keyof typeof variants = "primary") => `${base} ${variants[variant]}`;

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants;
  /** Disables the button while a request runs, which prevents double submits. */
  busy?: boolean;
}

export function Button({ variant, busy = false, disabled, className = "", type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy}
      className={`${buttonClass(variant)} ${className}`}
      {...props}
    />
  );
}
