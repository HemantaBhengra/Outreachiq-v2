import { Pagination as BasePagination } from "@/components/base/pagination/pagination";
import type { Page } from "../types/api";

interface PaginationProps {
  pagination: Page<unknown>["pagination"];
  onChange: (page: number) => void;
}

export function Pagination({ pagination: { page, pageSize, total }, onChange }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1 && page === 1) return null;
  return (
    <div className="border-t border-border-table px-5 py-3">
      {/* After deletions the current page can lie behind the last one. */}
      <BasePagination
        aria-label="Pages"
        page={page}
        totalPages={Math.max(pages, page)}
        onChange={(next) => onChange(Math.min(next, pages))}
      />
    </div>
  );
}
