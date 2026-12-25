import type { ReactNode } from "react";

/** Sets the tab title too: React moves <title> into the document head. */
export const PageHeader = ({ title, actions }: { title: string; actions?: ReactNode }) => (
  <header className="flex flex-wrap items-center justify-between gap-3">
    <title>{`${title} – OutreachIQ`}</title>
    <h1 className="min-w-0 font-serif text-3xl leading-tight break-words">{title}</h1>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </header>
);

export const Card = ({ title, actions, children }: { title?: string; actions?: ReactNode; children: ReactNode }) => (
  <section className="rounded-sm border border-line bg-white">
    {title && (
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-2">
        <h2 className="font-serif text-lg">{title}</h2>
        {actions}
      </div>
    )}
    {children}
  </section>
);

const statColumns = { 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" };

/** One ruled strip of figures. The gaps between the cells are the lines. */
export const Stats = ({ columns, live, children }: { columns: keyof typeof statColumns; live?: boolean; children: ReactNode }) => (
  <dl
    aria-live={live ? "polite" : undefined}
    className={`grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-line bg-line ${statColumns[columns]}`}
  >
    {children}
  </dl>
);

export const Stat = ({ label, value, hint }: { label: string; value: string; hint?: string }) => (
  <div className="bg-white px-5 py-4 max-lg:last:odd:col-span-2">
    <dt className="text-sm text-ink-soft">{label}</dt>
    <dd className="mt-1 font-serif text-3xl">{value}</dd>
    {hint && <dd className="mt-1 text-xs text-ink-soft">{hint}</dd>}
  </div>
);
