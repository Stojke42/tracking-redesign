import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Inbox, Search } from 'lucide-react';
import { cn } from './cn';
import { Input } from './forms';
import { Checkbox } from './forms';
import { Button, EmptyState } from './primitives';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number | null | undefined;
  align?: 'left' | 'right' | 'center';
  className?: string;
  hideOnMobile?: boolean;
  width?: string;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  searchText,
  searchPlaceholder = 'Pretraga…',
  pageSize = 15,
  onRowClick,
  selectedKey,
  toolbar,
  empty,
  initialSort,
  dense,
  selection,
  className,
  hideSearch,
  stickyHeader = true,
  footer,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  pageSize?: number;
  onRowClick?: (row: T) => void;
  selectedKey?: string | null;
  toolbar?: ReactNode;
  empty?: ReactNode;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  dense?: boolean;
  selection?: { selected: string[]; onChange: (keys: string[]) => void };
  className?: string;
  hideSearch?: boolean;
  stickyHeader?: boolean;
  footer?: ReactNode;
}) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(initialSort ?? null);
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    if (!q || !searchText) return rows;
    const n = q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return rows.filter((r) => searchText(r).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(n));
  }, [rows, q, searchText]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return filtered;
    const sv = col.sortValue;
    return [...filtered].sort((a, b) => {
      const va = sv(a);
      const vb = sv(b);
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'sr');
      return sort.dir === 'asc' ? r : -r;
    });
  }, [filtered, sort, columns]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  useEffect(() => {
    if (page >= pages) setPage(0);
  }, [pages, page]);
  const visible = sorted.slice(page * pageSize, page * pageSize + pageSize);

  const toggleSort = (key: string) => {
    setSort((s) => (s?.key === key ? (s.dir === 'asc' ? { key, dir: 'desc' } : null) : { key, dir: 'asc' }));
  };

  const allKeys = sorted.map(rowKey);
  const allSelected = selection && allKeys.length > 0 && allKeys.every((k) => selection.selected.includes(k));
  const someSelected = selection && allKeys.some((k) => selection.selected.includes(k));

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      {(!hideSearch && searchText) || toolbar ? (
        <div className="flex flex-wrap items-center gap-2 pb-3">
          {!hideSearch && searchText && (
            <div className="w-full sm:w-64">
              <Input
                icon={Search}
                inputSize="sm"
                placeholder={searchPlaceholder}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(0);
                }}
              />
            </div>
          )}
          {toolbar}
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-auto rounded-xl bg-primary shadow-xs ring-1 ring-secondary ring-inset">
        <table className="w-full border-separate border-spacing-0 text-left">
          <thead className={cn(stickyHeader && 'sticky top-0 z-10')}>
            <tr>
              {selection && (
                <th className="w-10 border-b border-secondary bg-secondary px-4">
                  <Checkbox
                    checked={!!allSelected}
                    indeterminate={!allSelected && !!someSelected}
                    onChange={(v) => selection.onChange(v ? Array.from(new Set([...selection.selected, ...allKeys])) : selection.selected.filter((k) => !allKeys.includes(k)))}
                  />
                </th>
              )}
              {columns.map((c) => (
                <th
                  key={c.key}
                  style={{ width: c.width }}
                  aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : c.sortValue ? 'none' : undefined}
                  className={cn(
                    'whitespace-nowrap border-b border-secondary bg-secondary px-4 text-xs font-semibold text-quaternary',
                    dense ? 'py-2' : 'py-3',
                    c.align === 'right' && 'text-right',
                    c.align === 'center' && 'text-center',
                    c.hideOnMobile && 'hidden md:table-cell',
                  )}
                >
                  {c.sortValue ? (
                    <button type="button" onClick={() => toggleSort(c.key)} className={cn('inline-flex items-center gap-1 rounded-sm outline-brand hover:text-secondary focus-visible:outline-2', c.align === 'right' && 'flex-row-reverse')}>
                      {c.header}
                      {sort?.key === c.key ? sort.dir === 'asc' ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden /> : <ChevronsUpDown size={12} className="text-fg-quaternary" aria-hidden />}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const k = rowKey(row);
              const sel = selectedKey === k;
              return (
                <tr
                  key={k}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  // Clickable rows are reachable and openable from the keyboard too.
                  tabIndex={onRowClick ? 0 : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                            e.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  aria-selected={onRowClick ? sel : undefined}
                  className={cn(
                    'group transition duration-100 ease-linear outline-brand focus-visible:outline-2 focus-visible:-outline-offset-2',
                    onRowClick && 'cursor-pointer',
                    sel ? 'bg-active' : 'hover:bg-primary_hover',
                  )}
                >
                  {selection && (
                    <td className="border-b border-secondary px-4">
                      <Checkbox
                        checked={selection.selected.includes(k)}
                        onChange={(v) => selection.onChange(v ? [...selection.selected, k] : selection.selected.filter((x) => x !== k))}
                      />
                    </td>
                  )}
                  {columns.map((c, i) => (
                    <td
                      key={c.key}
                      className={cn(
                        'whitespace-nowrap border-b border-secondary px-4 text-sm text-tertiary',
                        dense ? 'py-2' : 'py-3',
                        c.align === 'right' && 'text-right tabular-nums',
                        c.align === 'center' && 'text-center',
                        c.hideOnMobile && 'hidden md:table-cell',
                        sel && i === 0 && !selection && 'shadow-[inset_3px_0_0_var(--color-fg-brand-primary)]',
                        c.className,
                      )}
                    >
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        {visible.length === 0 && (empty ?? <EmptyState icon={Inbox} title="Nema podataka" description="Nijedan zapis ne odgovara zadatim kriterijumima." />)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-sm text-tertiary">
        <div>
          {sorted.length === 0 ? '0 zapisa' : `${page * pageSize + 1}–${Math.min(sorted.length, (page + 1) * pageSize)} od ${sorted.length} zapisa`}
          {selection && selection.selected.length > 0 && <span className="ml-2 font-medium text-brand-secondary">· {selection.selected.length} izabrano</span>}
        </div>
        {footer}
        {pages > 1 && (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" icon={ChevronLeft} disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Prethodna strana" />
            <span className="px-2 font-medium tabular-nums text-secondary" aria-live="polite">
              Strana {page + 1} od {pages}
            </span>
            <Button variant="outline" size="icon-sm" icon={ChevronRight} disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Sledeća strana" />
          </div>
        )}
      </div>
    </div>
  );
}
