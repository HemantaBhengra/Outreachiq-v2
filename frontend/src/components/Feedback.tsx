import { RiCheckboxCircleFill, RiErrorWarningFill } from "@remixicon/react";
import type { ReactNode } from "react";
import { Spinner } from "@/components/base/spinner/spinner";
import { errorMessage } from "../lib/errors";
import { Button } from "./Button";

export const Loading = ({ label = "Loading…" }: { label?: string }) => (
  <p role="status" className="flex items-center gap-2 p-6 text-body-regular text-text-secondary">
    <Spinner aria-hidden size="sm" />
    {label}
  </p>
);

export const ErrorBox = ({ children }: { children: ReactNode }) => (
  <div
    role="alert"
    className="flex items-center gap-2.5 rounded-xl bg-notification-error-background px-3.5 py-3 text-body-medium text-status-rose-text"
  >
    <RiErrorWarningFill aria-hidden className="size-5 shrink-0 text-notification-error-foreground" />
    {children}
  </div>
);

export const ErrorAlert = ({ error, onRetry }: { error: unknown; onRetry?: () => void }) => (
  <ErrorBox>
    <span className="min-w-0 grow break-words">{errorMessage(error)}</span>
    {onRetry && (
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    )}
  </ErrorBox>
);

export const Notice = ({ children }: { children: ReactNode }) => (
  <p role="status" className="flex items-center gap-2.5 rounded-xl bg-accent-100 px-3.5 py-3 text-body-medium text-accent-700">
    <RiCheckboxCircleFill aria-hidden className="size-5 shrink-0 text-accent-500" />
    <span className="min-w-0 break-words">{children}</span>
  </p>
);

export const EmptyState = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="space-y-1 px-5 py-12 text-center text-body-regular text-text-secondary">
    <p className="text-headline-medium text-text-primary">{title}</p>
    {children}
  </div>
);

interface QueryStateProps<Data> {
  query: { data: Data | undefined; error: unknown; refetch: () => unknown };
  children: (data: Data) => ReactNode;
}

/** Shows loading or an error until there is data. Old data stays visible if a refresh fails. */
export function QueryState<Data>({ query, children }: QueryStateProps<Data>) {
  if (query.data === undefined) {
    return query.error ? <ErrorAlert error={query.error} onRetry={() => void query.refetch()} /> : <Loading />;
  }
  return (
    <>
      {query.error ? <ErrorAlert error={query.error} onRetry={() => void query.refetch()} /> : null}
      {children(query.data)}
    </>
  );
}
