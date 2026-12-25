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
      className="m-auto w-[calc(100%-2rem)] max-w-lg space-y-4 rounded-sm border-t-4 border-green p-6 text-ink shadow-xl backdrop:bg-green-dark/50"
    >
      <h2 id={titleId} className="font-serif text-xl">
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
    <div className="text-sm text-ink-soft">{children}</div>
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
