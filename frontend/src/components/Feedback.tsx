import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { errorMessage } from "../lib/errors";
import { Button } from "./Button";

export const Loading = ({ label = "Loading…" }: { label?: string }) => (
  <p role="status" className="flex items-center gap-2 p-6 text-sm text-ink-soft">
    <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
    {label}
  </p>
);

export const ErrorAlert = ({ error, onRetry }: { error: unknown; onRetry?: () => void }) => (
  <div role="alert" className="flex items-center gap-3 rounded-sm border border-seal bg-white p-3 text-sm text-seal">
    <CircleAlert aria-hidden className="size-4 shrink-0" />
    <span className="grow">{errorMessage(error)}</span>
    {onRetry && (
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    )}
  </div>
);

export const Notice = ({ children }: { children: ReactNode }) => (
  <p role="status" className="flex items-center gap-3 rounded-sm border border-green bg-white p-3 text-sm text-green">
    <CircleCheck aria-hidden className="size-4 shrink-0" />
    {children}
  </p>
);

export const EmptyState = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="space-y-2 px-5 py-12 text-center text-sm text-ink-soft">
    <p className="font-serif text-lg text-ink">{title}</p>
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
