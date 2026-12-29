import type { ButtonHTMLAttributes, ComponentType } from "react";
import { Button as BaseButton, buttonStyles } from "@/components/base/buttons/button";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { cx } from "@/utils/cx";

/** "quiet" is for actions repeated in every table row. */
type Variant = "primary" | "secondary" | "danger" | "quiet";

const quiet = "-my-1.5 bg-transparent text-text-primary hover:bg-neutral-100 active:bg-neutral-200";

/** For links that look like buttons. */
export const buttonClass = (variant: "primary" | "secondary" = "primary") =>
  cx(buttonStyles.base, buttonStyles.size.medium, buttonStyles.variant[variant], "gap-1.5 px-3");

const BusyIcon = ({ className }: { className?: string }) => (
  <SpinnerGlyph size="sm" className={cx(className, "text-current")} />
);

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  icon?: ComponentType<{ className?: string }>;
  /** Disables the button while a request runs, which prevents double submits. */
  busy?: boolean;
}

export function Button({ variant = "primary", icon, busy = false, disabled, className, ...props }: ButtonProps) {
  return (
    <BaseButton
      variant={variant === "quiet" ? "ghost" : variant}
      size={variant === "quiet" ? "small" : "medium"}
      leadingIcon={busy ? BusyIcon : icon}
      disabled={disabled || busy}
      aria-busy={busy}
      className={cx(variant === "quiet" && quiet, className)}
      {...props}
    />
  );
}
