import React, { useState, useMemo } from 'react';
import { Search, ChevronDown, ChevronUp, ChevronsUpDown } from 'lucide-react';

export type DataGridDensity = 'comfortable' | 'compact' | 'condensed';
export type DataGridSortDirection = 'asc' | 'desc';

export interface ColumnDef<T> {
  key?: string;
  id?: string;
  header: string;
  accessorKey?: keyof T;
  render?: (row: T) => React.ReactNode;
  cell?: (info: { row: T; value: unknown }) => React.ReactNode;
  className?: string;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  width?: string;
}

export interface DataGridProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  sorting?: boolean;
  filtering?: boolean;
  rowSelection?: 'single' | 'multiple';
  density?: DataGridDensity;
  stickyHeader?: boolean;
  emptyState?: React.ReactNode;
  loadingState?: React.ReactNode;
  isLoading?: boolean;
  onRowClick?: (row: T) => void;
  keyExtractor?: (row: T, index: number) => string;
  className?: string;
  ariaLabel?: string;
}

const alignClasses = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

const densityClasses: Record<DataGridDensity, string> = {
  comfortable: 'py-3.5 px-4 text-sm',
  compact: 'py-2 px-3 text-xs',
  condensed: 'py-1 px-2 text-xs',
};

const densityHeaderClasses: Record<DataGridDensity, string> = {
  comfortable: 'py-3 px-4 text-xs',
  compact: 'py-2 px-3 text-[11px]',
  condensed: 'py-1 px-2 text-[10px]',
};

export function DataGrid<T>({
  columns,
  data,
  sorting = true,
  filtering = false,
  rowSelection,
  density = 'comfortable',
  stickyHeader = true,
  emptyState,
  loadingState,
  isLoading = false,
  onRowClick,
  keyExtractor,
  className = '',
  ariaLabel = 'Data grid',
}: DataGridProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<DataGridSortDirection>('asc');
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const getRowId = (row: T, index: number): string => {
    if (keyExtractor) return keyExtractor(row, index);
    const candidate = (row as Record<string, unknown>).id;
    return candidate != null ? String(candidate) : String(index);
  };

  const handleSort = (colKey: string) => {
    if (!sorting) return;
    if (sortKey === colKey) {
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else {
        setSortKey(null);
        setSortDirection('asc');
      }
    } else {
      setSortKey(colKey);
      setSortDirection('asc');
    }
  };

  const filteredData = useMemo(() => {
    if (!filtering || !filterQuery.trim()) return data;
    const q = filterQuery.toLowerCase();
    return data.filter((row) =>
      Object.values(row as Record<string, unknown>).some(
        (val) => val != null && String(val).toLowerCase().includes(q)
      )
    );
  }, [data, filtering, filterQuery]);

  const sortedData = useMemo(() => {
    if (!sortKey || !sorting) return filteredData;

    return [...filteredData].sort((a, b) => {
      const aVal = (a as Record<string, unknown>)[sortKey];
      const bVal = (b as Record<string, unknown>)[sortKey];

      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;

      let comparison = 0;
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        comparison = aVal - bVal;
      } else {
        comparison = String(aVal).localeCompare(String(bVal));
      }

      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [filteredData, sortKey, sortDirection, sorting]);

  const handleRowSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!rowSelection) return;
    if (rowSelection === 'single') {
      setSelectedIds(new Set([id]));
    } else {
      const next = new Set(selectedIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setSelectedIds(next);
    }
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {filtering && (
        <div className="flex items-center gap-2 max-w-sm">
          <div className="relative w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter table rows..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)]"
            />
          </div>
        </div>
      )}

      <div className="table-container rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] overflow-x-auto shadow-xs">
        <table className="min-w-full divide-y divide-[var(--color-border-subtle)] text-left" aria-label={ariaLabel}>
          <thead className={`bg-[var(--color-bg-primary)] ${stickyHeader ? 'sticky top-0 z-10' : ''}`}>
            <tr>
              {rowSelection && (
                <th scope="col" className="w-10 px-3 py-2 text-center">
                  <span className="sr-only">Select row</span>
                </th>
              )}
              {columns.map((col, idx) => {
                const colKey = col.key || col.id || String(col.accessorKey) || String(idx);
                const isSortable = sorting && col.sortable !== false;
                const isSorted = sortKey === colKey;

                return (
                  <th
                    key={colKey}
                    scope="col"
                    style={col.width ? { width: col.width } : undefined}
                    className={`
                      ${densityHeaderClasses[density]}
                      font-bold text-[var(--color-text-secondary)] uppercase tracking-wider
                      ${alignClasses[col.align || 'left']}
                      ${isSortable ? 'cursor-pointer select-none hover:bg-[var(--color-border-subtle)]/40 transition-colors' : ''}
                      ${col.className || ''}
                    `}
                    onClick={isSortable ? () => handleSort(colKey) : undefined}
                    aria-sort={isSorted ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    <div className="inline-flex items-center gap-1.5">
                      <span>{col.header}</span>
                      {isSortable && (
                        <span className="text-[var(--color-text-muted)]" aria-hidden="true">
                          {isSorted ? (
                            sortDirection === 'asc' ? (
                              <ChevronUp className="w-3.5 h-3.5 text-[var(--color-brand-primary)]" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-[var(--color-brand-primary)]" />
                            )
                          ) : (
                            <ChevronsUpDown className="w-3.5 h-3.5 opacity-40 hover:opacity-100" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]">
            {isLoading ? (
              <tr>
                <td colSpan={columns.length + (rowSelection ? 1 : 0)} className="py-12 text-center text-sm text-[var(--color-text-muted)]">
                  {loadingState || 'Loading records...'}
                </td>
              </tr>
            ) : sortedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (rowSelection ? 1 : 0)} className="py-12 text-center text-sm text-[var(--color-text-muted)]">
                  {emptyState || 'No records found.'}
                </td>
              </tr>
            ) : (
              sortedData.map((row, index) => {
                const rowId = getRowId(row, index);
                const isSelected = selectedIds.has(rowId);

                return (
                  <tr
                    key={rowId}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`
                      hover:bg-[var(--color-bg-primary)]/70 transition-colors
                      ${onRowClick ? 'cursor-pointer' : ''}
                      ${isSelected ? 'bg-[var(--color-brand-primary-light)]/40' : ''}
                    `}
                  >
                    {rowSelection && (
                      <td className="w-10 px-3 py-2 text-center" onClick={(e) => handleRowSelect(rowId, e)}>
                        <input
                          type={rowSelection === 'single' ? 'radio' : 'checkbox'}
                          checked={isSelected}
                          onChange={() => {}}
                          aria-label={`Select row ${index + 1}`}
                          className="rounded border-[var(--color-border-default)] text-[var(--color-brand-primary)] focus:ring-[var(--color-brand-primary)]"
                        />
                      </td>
                    )}
                    {columns.map((col, idx) => {
                      const colKey = col.key || col.id || String(col.accessorKey) || String(idx);
                      const rawValue = col.accessorKey ? (row as Record<string, unknown>)[col.accessorKey as string] : undefined;

                      return (
                        <td
                          key={colKey}
                          className={`
                            ${densityClasses[density]}
                            text-[var(--color-text-primary)]
                            ${alignClasses[col.align || 'left']}
                            ${col.className || ''}
                          `}
                        >
                          {col.render
                            ? col.render(row)
                            : col.cell
                            ? col.cell({ row, value: rawValue })
                            : (rawValue as React.ReactNode) ?? '—'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
