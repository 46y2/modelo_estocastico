import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Language } from '../data/advisoryData';

export interface TablePaginationState<T> {
  page: number;
  pageSize: number; // 0 means "All"
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  pageItems: T[];
  setPage: (next: number) => void;
  setPageSize: (size: number) => void;
}

export function useTablePagination<T>(
  items: T[],
  defaultPageSize = 10,
  resetKey?: string | number
): TablePaginationState<T> {
  const [page, setPageState] = useState<number>(1);
  const [pageSize, setPageSizeState] = useState<number>(defaultPageSize);

  const totalItems = items.length;
  const effectiveSize = pageSize <= 0 ? Math.max(1, totalItems) : pageSize;
  const totalPages = Math.max(1, Math.ceil(totalItems / effectiveSize));

  useEffect(() => {
    setPageState(1);
  }, [resetKey]);

  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = totalItems === 0 ? 0 : (safePage - 1) * effectiveSize;
  const endIndex = pageSize <= 0 ? totalItems : Math.min(totalItems, startIndex + effectiveSize);

  const pageItems = useMemo(() => {
    if (pageSize <= 0) return items;
    return items.slice(startIndex, endIndex);
  }, [items, pageSize, startIndex, endIndex]);

  const setPage = (next: number) => {
    setPageState(Math.min(Math.max(1, next), totalPages));
  };

  const setPageSize = (size: number) => {
    setPageSizeState(size);
    setPageState(1);
  };

  return {
    page: safePage,
    pageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    pageItems,
    setPage,
    setPageSize,
  };
}

interface TablePaginationProps {
  lang: Language;
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (next: number) => void;
  onPageSizeChange: (size: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: { es: string; en: string };
}

export function TablePagination({
  lang,
  page,
  pageSize,
  totalItems,
  totalPages,
  startIndex,
  endIndex,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 10, 25, 50],
  itemLabel = { es: 'filas', en: 'rows' },
}: TablePaginationProps) {
  if (totalItems === 0) return null;

  const pageNumbers: (number | 'ellipsis')[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pageNumbers.push(i);
  } else {
    pageNumbers.push(1);
    if (page > 3) pageNumbers.push('ellipsis');
    const winStart = Math.max(2, page - 1);
    const winEnd = Math.min(totalPages - 1, page + 1);
    for (let i = winStart; i <= winEnd; i++) pageNumbers.push(i);
    if (page < totalPages - 2) pageNumbers.push('ellipsis');
    pageNumbers.push(totalPages);
  }

  const shownStart = totalItems === 0 ? 0 : startIndex + 1;

  return (
    <div
      className="table-pagination-bar"
      role="navigation"
      aria-label={lang === 'es' ? 'Paginación de tabla' : 'Table pagination'}
    >
      <div className="table-pagination-info">
        {lang === 'es' ? (
          <>
            Mostrando <strong>{shownStart}–{endIndex}</strong> de <strong>{totalItems}</strong>{' '}
            {itemLabel.es}
          </>
        ) : (
          <>
            Showing <strong>{shownStart}–{endIndex}</strong> of <strong>{totalItems}</strong>{' '}
            {itemLabel.en}
          </>
        )}
      </div>

      <div className="table-pagination-controls">
        <label className="table-pagination-size">
          <span>{lang === 'es' ? 'Ver:' : 'Show:'}</span>
          <select
            className="table-pagination-select"
            aria-label={lang === 'es' ? 'Filas por página' : 'Rows per page'}
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
            <option value={0}>{lang === 'es' ? 'Todas' : 'All'}</option>
          </select>
        </label>

        {pageSize > 0 && totalPages > 1 && (
          <>
            <button
              type="button"
              className="table-page-btn"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              aria-label={lang === 'es' ? 'Página anterior' : 'Previous page'}
            >
              <ChevronLeft size={13} />
            </button>

            {pageNumbers.map((item, idx) =>
              item === 'ellipsis' ? (
                <span
                  key={`el-${idx}`}
                  className="font-mono-tech"
                  style={{ fontSize: '0.68rem', color: 'var(--text-muted)', padding: '0 0.2rem' }}
                >
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  className={`table-page-btn ${item === page ? 'active' : ''}`}
                  aria-current={item === page ? 'page' : undefined}
                  onClick={() => onPageChange(item)}
                >
                  {item}
                </button>
              )
            )}

            <button
              type="button"
              className="table-page-btn"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              aria-label={lang === 'es' ? 'Página siguiente' : 'Next page'}
            >
              <ChevronRight size={13} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
