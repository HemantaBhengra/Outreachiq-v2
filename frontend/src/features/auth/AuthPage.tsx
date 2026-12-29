import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router";
import { Button } from "../../components/Button";
import { ErrorAlert } from "../../components/Feedback";
import { Field } from "../../components/Field";
import { queryClient } from "../../lib/queryClient";
import { session } from "../../lib/session";
import { applyFieldErrors, loginSchema, registerSchema, zodResolver } from "../../lib/validation";
import { authApi } from "../../services/auth";
import type { Session } from "../../types/api";

export const AuthLayout = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background-secondary-default px-4 py-10">
    <title>{`${title} – OutreachIQ`}</title>
    <p className="flex items-center gap-2.5 text-title-3-semibold text-text-primary">
      <img src="/logo.svg" alt="" className="size-8" />
      OutreachIQ
    </p>
    <main className="black-buttons w-full max-w-md space-y-5 rounded-3xl border border-border-button-default bg-background-primary-default p-6 shadow-xs sm:p-8">
      <h1 className="text-title-2-semibold text-text-primary">{title}</h1>
      {children}
    </main>
    <p className="max-w-sm text-center text-balance text-body-regular text-text-secondary">
      Write one email, send it to your whole list, and see who received it.
    </p>
  </div>
);

/** Saving the token re-renders the router, which then opens the private pages. */
const startSession = ({ token }: Session) => {
  queryClient.clear(); // Nothing from a previous user may stay visible.
  session.setToken(token);
};

export function LoginPage() {
  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const login = useMutation({
    mutationFn: authApi.login,
    onSuccess: startSession,
    onError: (error) => applyFieldErrors(error, form.setError),
  });
  const { errors } = form.formState;
  return (
    <AuthLayout title="Sign in">
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => login.mutate(values))}>
        {login.error && <ErrorAlert error={login.error} />}
        <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...form.register("password")}
        />
        <Button type="submit" busy={login.isPending} className="w-full">
          Sign in
        </Button>
      </form>
      <p className="text-body-regular">
        <Link to="/forgot-password" className="link">
          Forgot your password?
        </Link>
      </p>
      <p className="text-body-regular">
        New here?{" "}
        <Link to="/register" className="link">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "" },
  });
  const register = useMutation({
    mutationFn: authApi.register,
    onSuccess: startSession,
    onError: (error) => applyFieldErrors(error, form.setError),
  });
  const { errors } = form.formState;
  return (
    <AuthLayout title="Create an account">
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => register.mutate(values))}>
        {register.error && <ErrorAlert error={register.error} />}
        <Field label="Name" autoComplete="name" error={errors.name?.message} {...form.register("name")} />
        <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters"
          error={errors.password?.message}
          {...form.register("password")}
        />
        <Button type="submit" busy={register.isPending} className="w-full">
          Create account
        </Button>
      </form>
      <p className="text-body-regular">
        Already registered?{" "}
        <Link to="/login" className="link">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
