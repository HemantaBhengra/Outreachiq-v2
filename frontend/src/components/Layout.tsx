import type { ReactNode } from "react";

/** Sets the tab title too: React moves <title> into the document head. */
export const PageHeader = ({ title, actions }: { title: string; actions?: ReactNode }) => (
  <header className="flex flex-wrap items-center justify-between gap-3">
    <title>{`${title} – OutreachIQ`}</title>
    <h1 className="min-w-0 text-2xl font-semibold break-words">{title}</h1>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </header>
);

export const Card = ({ title, actions, children }: { title?: string; actions?: ReactNode; children: ReactNode }) => (
  <section className="rounded-lg border border-slate-200 bg-white">
    {title && (
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <h2 className="font-semibold">{title}</h2>
        {actions}
      </div>
    )}
    {children}
  </section>
);

export const StatTile = ({ label, value, hint }: { label: string; value: string; hint?: string }) => (
  <div className="rounded-lg border border-slate-200 bg-white p-4">
    <dt className="text-sm text-slate-600">{label}</dt>
    <dd className="mt-1 text-2xl font-semibold">{value}</dd>
    {hint && <dd className="mt-1 text-xs text-slate-600">{hint}</dd>}
  </div>
);
