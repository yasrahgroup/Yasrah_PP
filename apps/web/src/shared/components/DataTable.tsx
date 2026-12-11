import React, { useState, useMemo } from 'react';
import { ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react';
import { Pagination } from './ui/Pagination';

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => React.ReactNode;
  className?: string;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  width?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T) => string;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  emptyAction?: { label: string; onClick: () => void };
  className?: string;
  sortable?: boolean;
  defaultSortKey?: string;
  defaultSortDirection?: 'asc' | 'desc';
  density?: 'comfortable' | 'compact' | 'condensed';
  stickyHeader?: boolean;
  ariaLabel?: string;
  /** Optional pagination support */
  pagination?: {
    page?: number;
    pageSize?: number;
    totalItems?: number;
    onPageChange?: (page: number) => void;
    onPageSizeChange?: (pageSize: number) => void;
  };
}

const alignClasses = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

const densityClasses = {
  comfortable: 'py-3',
  compact: 'py-2',
  condensed: 'py-1.5',
};

const densityHeaderClasses = {
  comfortable: 'py-3',
  compact: 'py-2',
  condensed: 'py-1.5',
};

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  onRowClick,
  emptyMessage = 'No records found',
  emptyAction,
  className,
  sortable = false,
  defaultSortKey,
  defaultSortDirection = 'asc',
  density = 'comfortable',
  stickyHeader = true,
  ariaLabel = 'Data table',
  pagination,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey || null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>(defaultSortDirection);

  // Client-side pagination state if pagination prop is provided without external callback
  const [clientPage, setClientPage] = useState<number>(pagination?.page || 1);
  const [clientPageSize, setClientPageSize] = useState<number>(pagination?.pageSize || 10);

  const sortedData = useMemo(() => {
    if (!sortKey || !sortable) return data;

    return [...data].sort((a, b) => {
      const aVal = (a as Record<string, unknown>)[sortKey];
      const bVal = (b as Record<string, unknown>)[sortKey];

      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;

      const aType = typeof aVal;
      const bType = typeof bVal;

      if (aType === 'number' && bType === 'number') {
        const aNumber = aVal as number;
        const bNumber = bVal as number;
        return sortDirection === 'asc' ? aNumber - bNumber : bNumber - aNumber;
      }

      if (aType === 'string' && bType === 'string') {
        const comparison = (aVal as string).localeCompare(bVal as string, undefined, { numeric: true });
        return sortDirection === 'asc' ? comparison : -comparison;
      }

      if (aVal instanceof Date && bVal instanceof Date) {
        return sortDirection === 'asc' ? aVal.getTime() - bVal.getTime() : bVal.getTime() - aVal.getTime();
      }

      const comparison = String(aVal).localeCompare(String(bVal), undefined, { numeric: true });
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [data, sortKey, sortDirection, sortable]);

  // Handle client-side pagination slicing if external onPageChange is NOT provided
  const displayData = useMemo(() => {
    if (!pagination) return sortedData;
    // If consumer handles pagination externally, don't slice
    if (pagination.onPageChange) return sortedData;

    const start = (clientPage - 1) * clientPageSize;
    return sortedData.slice(start, start + clientPageSize);
  }, [sortedData, pagination, clientPage, clientPageSize]);

  const [sortAnnouncement, setSortAnnouncement] = useState('');

  const handleSort = (key: string, header?: string) => {
    if (!sortable) return;
    let nextDirection: 'asc' | 'desc' = 'asc';
    if (sortKey === key) {
      nextDirection = sortDirection === 'asc' ? 'desc' : 'asc';
      setSortDirection(nextDirection);
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
    setSortAnnouncement(`Sorted by ${header || key} ${nextDirection === 'asc' ? 'ascending' : 'descending'}`);
  };

  const getSortIcon = (key: string) => {
    if (sortKey !== key) return <ArrowUpDown className="w-icon-sm h-icon-sm opacity-40" aria-hidden="true" />;
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-icon-sm h-icon-sm text-[var(--color-brand-primary)]" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-icon-sm h-icon-sm text-[var(--color-brand-primary)]" aria-hidden="true" />
    );
  };

  if (data.length === 0) {
    return (
      <div className="text-center py-12 text-[var(--color-text-muted)]" role="status" aria-live="polite">
        <p className="text-base mb-4">{emptyMessage}</p>
        {emptyAction && (
          <button
            onClick={emptyAction.onClick}
            className="btn-primary inline-flex items-center gap-2 min-w-[var(--touch-target-min)] min-h-[var(--touch-target-min)]"
          >
            {emptyAction.label}
          </button>
        )}
      </div>
    );
  }

  const containerClass = `table-container ${stickyHeader ? 'sticky-header' : ''} ${className || ''}`;

  const effectivePage = pagination?.page ?? clientPage;
  const effectivePageSize = pagination?.pageSize ?? clientPageSize;
  const effectiveTotalItems = pagination?.totalItems ?? sortedData.length;
  const totalPages = Math.ceil(effectiveTotalItems / effectivePageSize);

  return (
    <div className="space-y-0 rounded-xl border border-[var(--color-border-subtle)] overflow-hidden shadow-sm bg-[var(--color-bg-surface)]">
      <div className={containerClass} role="region" aria-label={ariaLabel} tabIndex={0}>
        <span className="sr-only" role="status" aria-live="polite">
          {sortAnnouncement}
        </span>
        <table className="table" role="grid" aria-rowcount={sortedData.length}>
          <thead className={stickyHeader ? 'sticky top-0 z-10' : ''}>
            <tr role="row">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`${alignClasses[col.align || 'left']} ${col.className || ''} ${densityHeaderClasses[density]} font-semibold text-caption text-[var(--color-text-secondary)] uppercase tracking-wider bg-[var(--color-bg-primary)] border-b border-[var(--color-border-subtle)] ${col.sortable ? 'cursor-pointer select-none hover:bg-[var(--color-border-subtle)]' : ''} focus-ring`}
                  style={{ width: col.width }}
                  onClick={() => col.sortable && handleSort(col.key, col.header)}
                  onKeyDown={(e) => {
                    if (col.sortable && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handleSort(col.key, col.header);
                    }
                  }}
                  tabIndex={col.sortable ? 0 : undefined}
                  aria-sort={sortKey === col.key ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
                >
                  <div className="flex items-center gap-1.5">
                    <span>{col.header}</span>
                    {col.sortable && (
                      <span className="text-[var(--color-text-muted)]" aria-hidden="true">
                        {getSortIcon(col.key)}
                      </span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayData.map((row, rowIndex) => (
              <tr
                key={keyExtractor(row)}
                onClick={() => onRowClick?.(row)}
                onKeyDown={(e) => {
                  if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onRowClick(row);
                  }
                }}
                tabIndex={onRowClick ? 0 : undefined}
                role="row"
                className={`${onRowClick ? 'cursor-pointer focus-ring' : ''} transition-colors ${
                  rowIndex % 2 === 0 ? '' : 'bg-[var(--color-bg-primary)]/50'
                } hover:bg-[var(--color-bg-surface-hover)]`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`${alignClasses[col.align || 'left']} ${col.className || ''} ${densityClasses[density]} text-sm text-[var(--color-text-primary)] border-b border-[var(--color-border-subtle)]`}
                  >
                    {col.render ? col.render(row) : String((row as Record<string, unknown>)[col.key] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pagination && totalPages > 1 && (
        <Pagination
          currentPage={effectivePage}
          totalPages={totalPages}
          totalItems={effectiveTotalItems}
          pageSize={effectivePageSize}
          onPageChange={(page) => {
            if (pagination.onPageChange) {
              pagination.onPageChange(page);
            } else {
              setClientPage(page);
            }
          }}
          onPageSizeChange={(newSize) => {
            if (pagination.onPageSizeChange) {
              pagination.onPageSizeChange(newSize);
            } else {
              setClientPageSize(newSize);
              setClientPage(1);
            }
          }}
        />
      )}
    </div>
  );
}

// Export column helper for convenience
export function createColumn<T>(config: Column<T>): Column<T> {
  return config;
}
