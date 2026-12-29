import { useForm } from "react-hook-form";
import { toast } from "@/components/base/toast/toast";
import { Button } from "../../components/Button";
import { ErrorAlert, QueryState } from "../../components/Feedback";
import { Field } from "../../components/Field";
import { Card, PageHeader } from "../../components/Layout";
import { useApiMutation } from "../../hooks/useApiMutation";
import { applyFieldErrors, nameSchema, zodResolver } from "../../lib/validation";
import { authApi } from "../../services/auth";
import type { User } from "../../types/api";
import { formatDate } from "../../utils/format";
import { useMe } from "../auth/useAuth";

function AccountForm({ user }: { user: User }) {
  const form = useForm({ resolver: zodResolver(nameSchema), defaultValues: { name: user.name } });
  const save = useApiMutation(authApi.updateMe, () => toast.success("Settings saved"));
  return (
    <form
      noValidate
      className="max-w-md space-y-4 px-5 pt-1 pb-5"
      onSubmit={form.handleSubmit((values) =>
        save.mutate(values, { onError: (error) => applyFieldErrors(error, form.setError) })
      )}
    >
      {save.error && <ErrorAlert error={save.error} />}
      <Field label="Name" autoComplete="name" error={form.formState.errors.name?.message} {...form.register("name")} />
      <dl className="space-y-2 text-body-regular">
        <div>
          <dt className="text-text-secondary">Email</dt>
          <dd>{user.email}</dd>
        </div>
        <div>
          <dt className="text-text-secondary">Replies to your campaigns</dt>
          <dd>Go to this email address, so recipients can see it</dd>
        </div>
        <div>
          <dt className="text-text-secondary">Member since</dt>
          <dd>{formatDate(user.createdAt)}</dd>
        </div>
      </dl>
      <Button type="submit" busy={save.isPending}>
        Save
      </Button>
    </form>
  );
}

export function SettingsPage() {
  const me = useMe();
  return (
    <>
      <PageHeader title="Settings" />
      <Card title="Account">
        <QueryState query={me}>{(user) => <AccountForm user={user} />}</QueryState>
      </Card>
      <Card title="Email sending">
        <p className="max-w-prose px-5 pb-5 text-body-regular leading-6 text-text-secondary">
          The email provider, sender address and sending speed are set on the server, in the worker's environment
          variables. By default emails are simulated and nobody receives them. API keys are never shown here.
        </p>
      </Card>
    </>
  );
}
