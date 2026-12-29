import { RiErrorWarningLine, RiQuestionLine } from "@remixicon/react";
import type { ComponentType, ReactNode } from "react";
import { Modal, ModalBody, ModalHeader } from "@/components/base/modal/modal";
import { Button } from "./Button";
import { ErrorAlert } from "./Feedback";

interface DialogProps {
  title: string;
  onClose: () => void;
  icon?: ComponentType<{ className?: string }>;
  danger?: boolean;
  children: ReactNode;
}

/**
 * Render it only while it is open. It keeps the focus inside, closes on Escape
 * and returns the focus afterwards. A click beside it does nothing, so nobody
 * loses what they typed.
 */
export const Dialog = ({ title, onClose, icon, danger, children }: DialogProps) => (
  <Modal isOpen isDismissable={false} onOpenChange={(open) => !open && onClose()}>
    <ModalHeader title={title} icon={icon} tone={danger ? "danger" : "default"} closeLabel="Close dialog" />
    <ModalBody className="space-y-4">{children}</ModalBody>
  </Modal>
);

interface ConfirmDialogProps extends Omit<DialogProps, "icon"> {
  confirmLabel: string;
  mutation: { isPending: boolean; error: unknown };
  onConfirm: () => void;
}

export const ConfirmDialog = ({ confirmLabel, mutation, onConfirm, children, ...dialog }: ConfirmDialogProps) => (
  <Dialog {...dialog} icon={dialog.danger ? RiErrorWarningLine : RiQuestionLine}>
    <div>{children}</div>
    {mutation.error ? <ErrorAlert error={mutation.error} /> : null}
    <div className="flex flex-wrap justify-end gap-2 pt-2">
      <Button variant="secondary" autoFocus onClick={dialog.onClose}>
        Cancel
      </Button>
      <Button variant={dialog.danger ? "danger" : "primary"} busy={mutation.isPending} onClick={onConfirm}>
        {confirmLabel}
      </Button>
    </div>
  </Dialog>
);
