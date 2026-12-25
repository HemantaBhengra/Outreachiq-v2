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
  <div className="grid min-h-screen grid-rows-[auto_1fr] bg-white lg:grid-cols-2 lg:grid-rows-1">
    <title>{`${title} – OutreachIQ`}</title>
    {/* The back of an envelope: the name on the flap, the message on the pocket. */}
    <div className="relative flex flex-col items-center justify-between bg-green p-5 text-center text-white lg:py-[14vh]">
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 hidden size-full lg:block"
      >
        <path d="M0 100 50 50 100 100Z" className="fill-green-dark/40" />
        <path d="M0 0 50 54 100 0Z" className="fill-green-dark" />
      </svg>
      <p className="relative font-serif text-2xl lg:text-5xl">OutreachIQ</p>
      <p className="relative hidden max-w-xs text-balance font-serif text-xl leading-relaxed lg:block">
        Write one email, send it to your whole list, and see who received it.
      </p>
    </div>
    <main className="mx-auto w-full max-w-md space-y-6 self-center px-6 py-10">
      <h1 className="font-serif text-3xl">{title}</h1>
      {children}
    </main>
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
      <p className="text-sm">
        <Link to="/forgot-password" className="link">
          Forgot your password?
        </Link>
      </p>
      <p className="text-sm">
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
      <p className="text-sm">
        Already registered?{" "}
        <Link to="/login" className="link">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
