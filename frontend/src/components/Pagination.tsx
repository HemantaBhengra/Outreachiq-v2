import type { Page } from "../types/api";
import { formatNumber } from "../utils/format";
import { Button } from "./Button";

interface PaginationProps {
  pagination: Page<unknown>["pagination"];
  onChange: (page: number) => void;
}

export function Pagination({ pagination: { page, pageSize, total }, onChange }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1 && page === 1) return null;
  return (
    <nav
      aria-label="Pages"
      className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm"
    >
      <span>
        Page {formatNumber(page)} of {formatNumber(pages)}
      </span>
      <span className="flex gap-2">
        {/* After deletions the current page can lie behind the last one. */}
        <Button variant="secondary" disabled={page <= 1} onClick={() => onChange(Math.min(page - 1, pages))}>
          Previous
        </Button>
        <Button variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Next
        </Button>
      </span>
    </nav>
  );
}
