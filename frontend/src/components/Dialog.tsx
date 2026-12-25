import { type ReactNode, useEffect, useId, useRef } from "react";
import { Button } from "./Button";
import { ErrorAlert } from "./Feedback";

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Render it only while it is open. The browser's own <dialog> keeps the focus
 * inside, closes on Escape and returns the focus afterwards.
 */
export function Dialog({ title, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto w-full max-w-lg space-y-4 rounded-lg p-5 text-slate-900 shadow-xl backdrop:bg-slate-900/40"
    >
      <h2 id={titleId} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

interface ConfirmDialogProps extends DialogProps {
  confirmLabel: string;
  danger?: boolean;
  mutation: { isPending: boolean; error: unknown };
  onConfirm: () => void;
}

export const ConfirmDialog = ({ confirmLabel, danger, mutation, onConfirm, children, ...dialog }: ConfirmDialogProps) => (
  <Dialog {...dialog}>
    <div className="text-sm text-slate-700">{children}</div>
    {mutation.error ? <ErrorAlert error={mutation.error} /> : null}
    <div className="flex justify-end gap-2">
      <Button variant="secondary" onClick={dialog.onClose}>
        Cancel
      </Button>
      <Button variant={danger ? "danger" : "primary"} busy={mutation.isPending} onClick={onConfirm}>
        {confirmLabel}
      </Button>
    </div>
  </Dialog>
);
