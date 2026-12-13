import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { Language } from '../data/advisoryData';

export type SortDirection = 'asc' | 'desc';

export interface TableSortState<K extends string = string> {
  key: K | null;
  dir: SortDirection;
  toggle: (key: K) => void;
  reset: () => void;
}

export function compareSortValues(
  a: string | number | boolean | null | undefined,
  b: string | number | boolean | null | undefined,
  dir: SortDirection
): number {
  const mult = dir === 'asc' ? 1 : -1;
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === 'number' && typeof b === 'number') {
    const safeA = Number.isFinite(a) ? a : -Infinity;
    const safeB = Number.isFinite(b) ? b : -Infinity;
    return (safeA - safeB) * mult;
  }
  if (typeof a === 'boolean' && typeof b === 'boolean') {
    return (Number(a) - Number(b)) * mult;
  }

  const strA = String(a).trim();
  const strB = String(b).trim();
  const numRx = /^[+-]?\s*\$?\s*([0-9]+(?:[.,][0-9]+)*)\s*(%|x|pp|m|h|b|k|M|MM|USD|CLP)?$/i;
  const mA = strA.match(numRx);
  const mB = strB.match(numRx);
  if (mA && mB) {
    const parseNum = (raw: string) => {
      const sign = raw.trim().startsWith('-') ? -1 : 1;
      const digits = raw.replace(/[^0-9.,]/g, '');
      const normalized =
        digits.includes(',') && digits.includes('.')
          ? digits.replace(/,/g, '')
          : digits.includes(',') && digits.split(',')[1]?.length === 3
          ? digits.replace(/,/g, '')
          : digits.replace(',', '.');
      return sign * Number(normalized);
    };
    const nA = parseNum(strA);
    const nB = parseNum(strB);
    if (Number.isFinite(nA) && Number.isFinite(nB)) {
      return (nA - nB) * mult;
    }
  }

  return strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' }) * mult;
}

export function useTableSort<T, K extends string>(
  items: T[],
  accessors: Record<K, (row: T) => string | number | boolean | null | undefined>,
  resetKey?: string | number
): { sortedItems: T[]; sort: TableSortState<K> } {
  const [sortKey, setSortKey] = useState<K | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  useEffect(() => {
    setSortKey(null);
    setSortDir('asc');
  }, [resetKey]);

  const toggle = (key: K) => {
    if (sortKey === key) {
      if (sortDir === 'asc') {
        setSortDir('desc');
      } else {
        setSortKey(null);
        setSortDir('asc');
      }
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const reset = () => {
    setSortKey(null);
    setSortDir('asc');
  };

  const sortedItems = useMemo(() => {
    if (!sortKey) return items;
    const getter = accessors[sortKey];
    if (!getter) return items;
    return [...items].sort((a, b) => compareSortValues(getter(a), getter(b), sortDir));
  }, [items, sortKey, sortDir, accessors]);

  return {
    sortedItems,
    sort: { key: sortKey, dir: sortDir, toggle, reset },
  };
}

interface SortableThProps<K extends string> {
  sortKey: K;
  sort: TableSortState<K>;
  align?: 'left' | 'right' | 'center';
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export function SortableTh<K extends string>({
  sortKey,
  sort,
  align = 'left',
  className = '',
  style,
  children,
}: SortableThProps<K>) {
  const isActive = sort.key === sortKey;
  const ariaSort = isActive ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  return (
    <th
      aria-sort={ariaSort}
      className={`sortable-th ${isActive ? 'sort-active' : ''} ${className}`.trim()}
      style={{ textAlign: align, ...style }}
    >
      <button
        type="button"
        className={`sort-th-btn sort-align-${align}`}
        onClick={() => sort.toggle(sortKey)}
      >
        <span className="sort-th-label">{children}</span>
        <span className="sort-th-icon" aria-hidden="true">
          {isActive ? (
            sort.dir === 'asc' ? (
              <ArrowUp size={10} />
            ) : (
              <ArrowDown size={10} />
            )
          ) : (
            <ArrowUpDown size={10} />
          )}
        </span>
      </button>
    </th>
  );
}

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
