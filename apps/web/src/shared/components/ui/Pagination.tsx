import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems?: number;
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  className?: string;
  showItemCount?: boolean;
}

export function Pagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize = 10,
  pageSizeOptions = [10, 25, 50, 100],
  onPageChange,
  onPageSizeChange,
  className = '',
  showItemCount = true,
}: PaginationProps) {
  if (totalPages <= 0) return null;

  const validCurrentPage = Math.max(1, Math.min(currentPage, totalPages));

  // Calculate visible page range with ellipsis
  const getPageNumbers = () => {
    const pages: (number | 'ellipsis')[] = [];
    const maxVisible = 5;

    if (totalPages <= maxVisible + 2) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      pages.push(1);
      const start = Math.max(2, validCurrentPage - 1);
      const end = Math.min(totalPages - 1, validCurrentPage + 1);

      if (start > 2) {
        pages.push('ellipsis');
      }

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      if (end < totalPages - 1) {
        pages.push('ellipsis');
      }

      pages.push(totalPages);
    }

    return pages;
  };

  const startItem = totalItems !== undefined ? (validCurrentPage - 1) * pageSize + 1 : undefined;
  const endItem = totalItems !== undefined ? Math.min(validCurrentPage * pageSize, totalItems) : undefined;

  return (
    <nav
      className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-[var(--color-bg-surface)] border-t border-[var(--color-border-subtle)] text-sm ${className}`}
      aria-label="Pagination Navigation"
    >
      <div className="flex items-center gap-4 text-[var(--color-text-secondary)] text-xs sm:text-sm">
        {showItemCount && totalItems !== undefined && (
          <span>
            Showing <strong className="font-semibold text-[var(--color-text-primary)]">{totalItems > 0 ? startItem : 0}</strong> to{' '}
            <strong className="font-semibold text-[var(--color-text-primary)]">{endItem}</strong> of{' '}
            <strong className="font-semibold text-[var(--color-text-primary)]">{totalItems}</strong> items
          </span>
        )}

        {onPageSizeChange && (
          <div className="flex items-center gap-1.5">
            <label htmlFor="pagination-page-size" className="text-xs text-[var(--color-text-muted)]">
              Per page:
            </label>
            <select
              id="pagination-page-size"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="text-xs py-1 px-2 border border-[var(--color-border-default)] rounded-md bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-brand-primary)]"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={validCurrentPage <= 1}
          className="p-1.5 rounded border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition"
          aria-label="First page"
          title="First page"
        >
          <ChevronsLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(validCurrentPage - 1)}
          disabled={validCurrentPage <= 1}
          className="p-1.5 rounded border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition"
          aria-label="Previous page"
          title="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1 mx-1">
          {getPageNumbers().map((p, idx) => {
            if (p === 'ellipsis') {
              return (
                <span key={`ellipsis-${idx}`} className="px-2 text-[var(--color-text-muted)] select-none">
                  …
                </span>
              );
            }
            const isActive = p === validCurrentPage;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-w-[32px] h-8 px-2 rounded text-xs font-medium transition ${
                  isActive
                    ? 'bg-[var(--color-brand-primary)] text-white shadow-sm'
                    : 'border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)]'
                }`}
              >
                {p}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(validCurrentPage + 1)}
          disabled={validCurrentPage >= totalPages}
          className="p-1.5 rounded border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition"
          aria-label="Next page"
          title="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={validCurrentPage >= totalPages}
          className="p-1.5 rounded border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition"
          aria-label="Last page"
          title="Last page"
        >
          <ChevronsRight className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
}
