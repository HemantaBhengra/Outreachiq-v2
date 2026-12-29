import type { RemixiconComponentType } from "@remixicon/react";
import type { ReactNode } from "react";

/** Sets the tab title too: React moves <title> into the document head. */
export const PageHeader = ({ title, actions }: { title: string; actions?: ReactNode }) => (
  <header className="flex flex-wrap items-center justify-between gap-3">
    <title>{`${title} – OutreachIQ`}</title>
    <h1 className="min-w-0 text-title-1-semibold break-words text-text-primary">{title}</h1>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </header>
);

export const Card = ({ title, actions, children }: { title?: string; actions?: ReactNode; children: ReactNode }) => (
  <section className="overflow-hidden rounded-2xl border border-border-button-default bg-background-primary-default shadow-xs [&>[role=alert]]:m-4">
    {title && (
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-5 pt-3 pb-2">
        <h2 className="text-headline-semibold text-text-primary">{title}</h2>
        {actions}
      </div>
    )}
    {children}
  </section>
);

const statColumns = { 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" };

export const Stats = ({ columns, live, children }: { columns: keyof typeof statColumns; live?: boolean; children: ReactNode }) => (
  <dl aria-live={live ? "polite" : undefined} className={`grid grid-cols-2 gap-3 ${statColumns[columns]}`}>
    {children}
  </dl>
);

interface StatProps {
  label: string;
  value: string;
  hint?: string;
  icon: RemixiconComponentType;
}

/** BoardUI's stat card without its trend, because the app does not track one. */
export const Stat = ({ label, value, hint, icon: Icon }: StatProps) => (
  <div className="flex min-w-0 flex-col rounded-2xl bg-background-secondary-default p-4 max-lg:last:odd:col-span-2">
    <dt className="text-body-medium text-text-secondary">
      <span className="mb-5 flex size-8 items-center justify-center rounded-lg bg-stat-card-icon-background shadow-xs">
        <Icon aria-hidden className="size-5 text-accent-600" />
      </span>
      {label}
    </dt>
    <dd className="mt-0.5 text-title-1-medium text-text-primary tabular-nums">{value}</dd>
    {hint && <dd className="mt-1 text-caption-1-medium text-text-secondary">{hint}</dd>}
  </div>
);
