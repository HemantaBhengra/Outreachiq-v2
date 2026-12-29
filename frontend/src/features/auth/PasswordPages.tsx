import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router";
import { Button } from "../../components/Button";
import { ErrorAlert, Notice } from "../../components/Feedback";
import { Field } from "../../components/Field";
import { queryClient } from "../../lib/queryClient";
import { session } from "../../lib/session";
import { applyFieldErrors, forgotPasswordSchema, newPasswordSchema, zodResolver } from "../../lib/validation";
import { authApi } from "../../services/auth";
import { AuthLayout } from "./AuthPage";

const SignInLink = () => (
  <p className="text-body-regular">
    <Link to="/login" className="link">
      Go to sign in
    </Link>
  </p>
);

export function ForgotPasswordPage() {
  const form = useForm({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: "" } });
  const request = useMutation({ mutationFn: authApi.forgotPassword });
  return (
    <AuthLayout title="Reset your password">
      {request.isSuccess ? (
        <Notice>
          If {request.variables.email} has an account, a link is on its way. It works for one hour.
        </Notice>
      ) : (
        <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => request.mutate(values))}>
          {request.error && <ErrorAlert error={request.error} />}
          <Field
            label="Email"
            type="email"
            autoComplete="email"
            hint="We send a link to this address"
            error={form.formState.errors.email?.message}
            {...form.register("email")}
          />
          <Button type="submit" busy={request.isPending} className="w-full">
            Send link
          </Button>
        </form>
      )}
      <SignInLink />
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  // Read once, then removed from the address bar and the browser history.
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "");
  const form = useForm({ resolver: zodResolver(newPasswordSchema), defaultValues: { password: "" } });
  const save = useMutation({
    mutationFn: ({ password }: { password: string }) => authApi.resetPassword({ token, password }),
    onMutate: () => window.history.replaceState(window.history.state, "", window.location.pathname),
    onSuccess: () => {
      // The change signed out every device, this one too.
      session.setToken(null);
      queryClient.clear();
    },
    onError: (error) => applyFieldErrors(error, form.setError),
  });
  return (
    <AuthLayout title="Choose a new password">
      {save.isSuccess ? (
        <>
          <Notice>Password changed. Sign in with your new password.</Notice>
          <SignInLink />
        </>
      ) : (
        <>
          <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
            {save.error && <ErrorAlert error={save.error} />}
            <Field
              label="New password"
              type="password"
              autoComplete="new-password"
              hint="At least 10 characters. This signs you out on every device."
              error={form.formState.errors.password?.message}
              {...form.register("password")}
            />
            <Button type="submit" busy={save.isPending} className="w-full">
              Change password
            </Button>
          </form>
          <p className="text-body-regular">
            <Link to="/forgot-password" className="link">
              Ask for a new link
            </Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
}
