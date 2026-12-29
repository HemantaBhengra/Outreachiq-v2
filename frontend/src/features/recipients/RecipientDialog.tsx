import { useForm } from "react-hook-form";
import { toast } from "@/components/base/toast/toast";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { ErrorAlert } from "../../components/Feedback";
import { Field } from "../../components/Field";
import { useApiMutation } from "../../hooks/useApiMutation";
import { applyFieldErrors, recipientSchema, zodResolver } from "../../lib/validation";
import { type RecipientInput, recipientsApi } from "../../services/recipients";
import type { Recipient } from "../../types/api";

/** Adds a recipient, or edits the given one. */
export function RecipientDialog({ recipient, onClose }: { recipient?: Recipient; onClose: () => void }) {
  const form = useForm<RecipientInput>({
    resolver: zodResolver(recipientSchema),
    defaultValues: { name: recipient?.name ?? "", email: recipient?.email ?? "" },
  });
  const save = useApiMutation(
    (input: RecipientInput) => (recipient ? recipientsApi.update(recipient.id, input) : recipientsApi.create(input)),
    () => {
      toast.success(recipient ? "Recipient saved" : "Recipient added");
      onClose();
    }
  );
  const { errors } = form.formState;
  return (
    <Dialog title={recipient ? "Edit recipient" : "Add recipient"} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((values) =>
          save.mutate(values, { onError: (error) => applyFieldErrors(error, form.setError) })
        )}
      >
        {save.error && <ErrorAlert error={save.error} />}
        <Field label="Name" autoFocus error={errors.name?.message} {...form.register("name")} />
        <Field label="Email" type="email" error={errors.email?.message} {...form.register("email")} />
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={save.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
