import type { ReactNode } from "react";

interface TableProps {
  label: string;
  columns: string[];
  /** Columns of numbers. Their cells need the class "num". */
  numeric?: string[];
  children: ReactNode;
}

/** Scrolls sideways on small screens instead of widening the page. */
export const Table = ({ label, columns, numeric = [], children }: TableProps) => (
  <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
    <table className="w-full text-left text-body-regular text-text-primary">
      <thead className="border-b border-border-table bg-background-secondary-default text-text-secondary">
        <tr>
          {columns.map((column) => (
            <th
              key={column}
              scope="col"
              className={`px-5 py-2.5 text-body-medium whitespace-nowrap ${numeric.includes(column) ? "text-right" : ""}`}
            >
              {column === "Actions" || column === "Select" ? <span className="sr-only">{column}</span> : column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-border-table [&_tr:hover]:bg-background-secondary-default/60 [&_.num]:text-right [&_.num]:tabular-nums [&_td]:px-5 [&_td]:py-3">
        {children}
      </tbody>
    </table>
  </div>
);
