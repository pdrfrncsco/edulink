'use client';

import React, { useId, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';
import { cn } from './cn';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';

export interface DataTablePagination {
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (nextPage: number) => void;
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  /** Marks this column as the `<th scope="row">` sticky row header on desktop and card header on mobile. */
  isRowHeader?: boolean;
  align?: 'left' | 'right' | 'center';
  headerClassName?: string;
  cellClassName?: string;
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  getRowKey: (row: T) => string;
  caption: string;
  /** Optional ID of an external heading describing this table for `aria-labelledby`. */
  labelledBy?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  emptyState?: React.ReactNode;
  loading?: boolean;
  /** Controlled server-side pagination state. When omitted, automatic client pagination uses `defaultPageSize`. */
  pagination?: DataTablePagination;
  /** Client-side page size when `pagination` is not provided (`0` disables client slicing). */
  defaultPageSize?: number;
  className?: string;
  tableClassName?: string;
}

const ALIGN_CLASSES: Record<NonNullable<DataTableColumn<unknown>['align']>, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

/**
 * Responsive accessible data table using `.table-wrapper` sticky headers
 * and container-query stacked cards on narrow screens (`< 600px`).
 */
export function DataTable<T>({
  columns,
  data,
  getRowKey,
  caption,
  labelledBy,
  emptyTitle = 'Sem registos para apresentar',
  emptyDescription,
  emptyAction,
  emptyState,
  loading = false,
  pagination,
  defaultPageSize = 12,
  className,
  tableClassName,
}: DataTableProps<T>) {
  const internalCaptionId = useId();
  const labelId = labelledBy || internalCaptionId;
  const [clientPage, setClientPage] = useState(1);

  const usingServerPagination = Boolean(pagination);
  const pageSize = pagination
    ? Math.max(1, pagination.pageSize)
    : defaultPageSize > 0
    ? defaultPageSize
    : Math.max(1, data.length);
  const totalCount = pagination ? pagination.totalCount : data.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const rawPage = pagination ? pagination.page : clientPage;
  const currentPage = Math.min(Math.max(1, rawPage), totalPages);
  const changePage = pagination ? pagination.onPageChange : setClientPage;

  const visibleRows =
    usingServerPagination || defaultPageSize <= 0
      ? data
      : data.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const rangeStart = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const rangeEnd = totalCount === 0 ? 0 : Math.min(totalCount, rangeStart + visibleRows.length - 1);
  const showPagination = !loading && totalPages > 1;

  if (!loading && data.length === 0) {
    return (
      <>
        {emptyState ?? (
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            action={emptyAction}
            compact
            className={className}
          />
        )}
      </>
    );
  }

  return (
    <div className={cn('space-y-3', className)}>
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={labelId}
        aria-busy={loading || undefined}
        className="table-wrapper"
      >
        <table className={cn('edulink-table text-xs sm:text-sm', tableClassName)}>
          <caption id={internalCaptionId} className="sr-only">
            {caption}
          </caption>
          <thead>
            <tr className="text-xs uppercase text-stone-600 border-b border-stone-200">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn('p-3 font-semibold', ALIGN_CLASSES[col.align || 'left'], col.headerClassName)}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              Array.from({ length: 3 }).map((_, rowIdx) => (
                <tr key={`skeleton-${rowIdx}`} aria-hidden="true">
                  {columns.map((col, colIdx) => (
                    <td key={col.key} className="p-3">
                      <Skeleton
                        className={cn(
                          'h-3.5',
                          colIdx === 0 ? 'w-36' : colIdx === columns.length - 1 ? 'w-20' : 'w-24'
                        )}
                      />
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              visibleRows.map((row) => (
                <tr key={getRowKey(row)} className="hover:bg-stone-50/70">
                  {columns.map((col) =>
                    col.isRowHeader ? (
                      <th
                        key={col.key}
                        scope="row"
                        className={cn('p-3 font-semibold text-stone-900', ALIGN_CLASSES[col.align || 'left'], col.cellClassName)}
                      >
                        {col.render(row)}
                      </th>
                    ) : (
                      <td
                        key={col.key}
                        data-label={col.header}
                        className={cn('p-3 text-stone-700', ALIGN_CLASSES[col.align || 'left'], col.cellClassName)}
                      >
                        {col.render(row)}
                      </td>
                    )
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showPagination && (
        <nav
          aria-label={`Paginação: ${caption}`}
          className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-stone-600"
        >
          <span>
            A exibir {rangeStart}–{rangeEnd} de {totalCount} registo(s) · Página {currentPage} de{' '}
            {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              disabled={currentPage <= 1}
              onClick={() => changePage(currentPage - 1)}
              leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              disabled={currentPage >= totalPages}
              onClick={() => changePage(currentPage + 1)}
              rightIcon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
            >
              Seguinte
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}
