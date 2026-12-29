import type { ReactNode } from "react";
import { Checkbox as BaseCheckbox } from "@/components/base/checkbox/checkbox";
import { cx } from "@/utils/cx";

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  /** Needed when there is no visible label. */
  "aria-label"?: string;
  children?: ReactNode;
}

/** The whole label can be clicked, and it fills the width it is given. */
export const Checkbox = ({ checked, disabled, className, ...props }: CheckboxProps) => (
  <BaseCheckbox
    isSelected={checked}
    isDisabled={disabled}
    className={cx("flex gap-3 [&>span:last-child:not([aria-hidden])]:min-w-0 [&>span:last-child:not([aria-hidden])]:grow", className)}
    {...props}
  />
);
