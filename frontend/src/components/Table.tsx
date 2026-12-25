import type { ReactNode } from "react";

/** Scrolls sideways on small screens instead of widening the page. */
export const Table = ({ label, columns, children }: { label: string; columns: string[]; children: ReactNode }) => (
  <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
    <table className="w-full text-left text-sm">
      <thead className="border-b border-slate-200 text-slate-600">
        <tr>
          {columns.map((column) => (
            <th key={column} scope="col" className="px-4 py-2 font-medium whitespace-nowrap">
              {column === "Actions" ? <span className="sr-only">Actions</span> : column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 [&_td]:px-4 [&_td]:py-2.5">{children}</tbody>
    </table>
  </div>
);
