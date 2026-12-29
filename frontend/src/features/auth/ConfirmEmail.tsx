import { type FormEvent, useState } from "react";
import { Button } from "../../components/Button";
import { ErrorAlert, Notice } from "../../components/Feedback";
import { Field } from "../../components/Field";
import { useApiMutation } from "../../hooks/useApiMutation";
import { fieldErrors } from "../../lib/errors";
import { authApi } from "../../services/auth";
import type { User } from "../../types/api";

/** Above every page until the user has typed in the code from the email. */
export function ConfirmEmail({ user }: { user: User }) {
  const [code, setCode] = useState("");
  const confirm = useApiMutation(authApi.confirmEmail);
  const resend = useApiMutation(authApi.sendVerification, () => confirm.reset());
  if (user.emailVerifiedAt) return confirm.isSuccess ? <Notice>Email confirmed. You can send campaigns now.</Notice> : null;

  const problem = fieldErrors(confirm.error)[0]?.message;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    confirm.mutate(code);
  };
  return (
    <section aria-labelledby="confirm-email" className="space-y-4 rounded-2xl border border-accent-200 bg-accent-50 p-5">
      <div className="space-y-1 text-body-regular">
        <h2 id="confirm-email" className="text-headline-semibold text-text-primary">
          Confirm your email to start sending
        </h2>
        <p className="text-text-secondary">
          Enter the 8-digit code we sent to <span className="font-medium break-words text-text-primary">{user.email}</span>. If you
          can't find it, check your spam folder or send a new one.
        </p>
      </div>
      <form noValidate onSubmit={submit} className="flex flex-wrap items-start gap-2">
        <div className="w-full sm:w-56">
          <Field
            label="Code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={20}
            value={code}
            error={problem}
            onChange={(event) => setCode(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2 sm:pt-6">
          <Button type="submit" busy={confirm.isPending} disabled={!code.trim()}>
            Confirm email
          </Button>
          <Button variant="secondary" busy={resend.isPending} onClick={() => resend.mutate(undefined)}>
            Send a new code
          </Button>
        </div>
      </form>
      {confirm.error && !problem && <ErrorAlert error={confirm.error} />}
      {resend.error && <ErrorAlert error={resend.error} />}
      {resend.isSuccess && !confirm.error && <Notice>New code on its way. Older codes stop working.</Notice>}
    </section>
  );
}
