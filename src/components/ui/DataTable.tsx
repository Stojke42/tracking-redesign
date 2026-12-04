import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Inbox, Search } from 'lucide-react';
import { cn } from './cn';
import { Input } from './forms';
import { Checkbox } from './forms';
import { EmptyState } from './primitives';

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
      <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full border-separate border-spacing-0 text-left">
          <thead className={cn(stickyHeader && 'sticky top-0 z-10')}>
            <tr>
              {selection && (
                <th className="w-9 border-b border-slate-200 bg-slate-50 px-3 dark:border-slate-800 dark:bg-slate-800/80">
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
                  className={cn(
                    'whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400',
                    dense ? 'py-2' : 'py-2.5',
                    c.align === 'right' && 'text-right',
                    c.align === 'center' && 'text-center',
                    c.hideOnMobile && 'hidden md:table-cell',
                  )}
                >
                  {c.sortValue ? (
                    <button onClick={() => toggleSort(c.key)} className={cn('inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200', c.align === 'right' && 'flex-row-reverse')}>
                      {c.header}
                      {sort?.key === c.key ? sort.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : <ChevronsUpDown size={12} className="opacity-40" />}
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
                  className={cn(
                    'group transition-colors',
                    onRowClick && 'cursor-pointer',
                    sel ? 'bg-brand-50/80 dark:bg-brand-500/10' : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40',
                  )}
                >
                  {selection && (
                    <td className="border-b border-slate-100 px-3 dark:border-slate-800/70">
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
                        'whitespace-nowrap border-b border-slate-100 px-3 text-[13px] text-slate-700 dark:border-slate-800/70 dark:text-slate-200',
                        dense ? 'py-1.5' : 'py-2.5',
                        c.align === 'right' && 'text-right tabular-nums',
                        c.align === 'center' && 'text-center',
                        c.hideOnMobile && 'hidden md:table-cell',
                        sel && i === 0 && !selection && 'shadow-[inset_3px_0_0_#2b7fff]',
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
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 text-xs text-slate-500 dark:text-slate-400">
        <div>
          {sorted.length === 0 ? '0 zapisa' : `${page * pageSize + 1}–${Math.min(sorted.length, (page + 1) * pageSize)} od ${sorted.length} zapisa`}
          {selection && selection.selected.length > 0 && <span className="ml-2 font-medium text-brand-600">· {selection.selected.length} izabrano</span>}
        </div>
        {footer}
        {pages > 1 && (
          <div className="flex items-center gap-1">
            <button disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-md p-1 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800">
              <ChevronLeft size={15} />
            </button>
            <span className="px-1 font-medium tabular-nums">
              {page + 1} / {pages}
            </span>
            <button disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="rounded-md p-1 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800">
              <ChevronRight size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
