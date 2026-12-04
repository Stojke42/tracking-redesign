import { forwardRef, useEffect, useMemo, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Calendar, Check, ChevronDown, Search, X } from 'lucide-react';
import { addDays, format, startOfMonth, subDays } from 'date-fns';
import { cn } from './cn';
import { matches } from '@/lib/format';

const baseNoW =
  'rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 transition focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-brand-500 dark:disabled:bg-slate-800/60';
const base = `w-full ${baseNoW}`;

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { icon?: typeof Search; invalid?: boolean; inputSize?: 'sm' | 'md' }>(
  function Input({ className, icon: Icon, invalid, inputSize = 'md', ...rest }, ref) {
    return (
      <div className="relative w-full">
        {Icon && <Icon size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />}
        <input
          ref={ref}
          className={cn(base, inputSize === 'sm' ? 'h-8 text-[13px]' : 'h-9', Icon && 'pl-8', invalid && 'border-red-400 focus:border-red-400 focus:ring-red-500/20', className)}
          {...rest}
        />
      </div>
    );
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn(base, 'min-h-[80px] py-2', className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { inputSize?: 'sm' | 'md' }>(function Select(
  { className, children, inputSize = 'md', ...rest },
  ref,
) {
  // width utilities passed via className size the wrapper, so selects behave inside flex toolbars
  const widthCls = (className ?? '').split(/\s+/).filter((c) => /^!?(w-|max-w-|min-w-)/.test(c));
  const otherCls = (className ?? '').split(/\s+/).filter((c) => c && !widthCls.includes(c));
  return (
    <div className={cn('relative', widthCls.length ? widthCls.join(' ') + ' shrink-0' : 'w-full')}>
      <select ref={ref} className={cn(base, 'appearance-none pr-8', inputSize === 'sm' ? 'h-8 text-[13px]' : 'h-9', otherCls)} {...rest}>
        {children}
      </select>
      <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
    </div>
  );
});

export function Field({ label, hint, error, children, required, className }: { label: string; hint?: string; error?: string | null; children: ReactNode; required?: boolean; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
      </span>
      {children}
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : hint ? <span className="mt-1 block text-[11px] text-slate-400">{hint}</span> : null}
    </label>
  );
}

export function Checkbox({
  checked,
  indeterminate,
  onChange,
  disabled,
  label,
  className,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange?: (v: boolean) => void;
  disabled?: boolean;
  label?: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('inline-flex cursor-pointer select-none items-center gap-2', disabled && 'cursor-not-allowed opacity-50', className)} onClick={(e) => e.stopPropagation()}>
      <span
        role="checkbox"
        aria-checked={indeterminate ? 'mixed' : checked}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (!disabled && (e.key === ' ' || e.key === 'Enter')) {
            e.preventDefault();
            onChange?.(!checked);
          }
        }}
        onClick={(e) => {
          e.preventDefault();
          if (!disabled) onChange?.(!checked);
        }}
        className={cn(
          'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
          checked || indeterminate ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900',
        )}
      >
        {indeterminate ? <span className="h-0.5 w-2 rounded bg-white" /> : checked ? <Check size={12} strokeWidth={3} /> : null}
      </span>
      {label && <span className="text-sm text-slate-700 dark:text-slate-200">{label}</span>}
    </label>
  );
}

export function Switch({ checked, onChange, disabled, label, size = 'md' }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: ReactNode; size?: 'sm' | 'md' }) {
  return (
    <label className={cn('inline-flex cursor-pointer select-none items-center gap-2.5', disabled && 'cursor-not-allowed opacity-50')} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
          size === 'sm' ? 'h-4 w-7' : 'h-5 w-9',
          checked ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-700',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 rounded-full bg-white shadow transition-transform',
            size === 'sm' ? 'h-3 w-3' : 'h-4 w-4',
            checked ? (size === 'sm' ? 'translate-x-3.5' : 'translate-x-[18px]') : 'translate-x-0.5',
          )}
        />
      </button>
      {label && <span className="text-sm text-slate-700 dark:text-slate-200">{label}</span>}
    </label>
  );
}

export function useClickOutside(ref: React.RefObject<HTMLElement>, onOut: () => void, active = true) {
  useEffect(() => {
    if (!active) return;
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOut();
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, onOut, active]);
}

export interface Option {
  value: string;
  label: string;
  hint?: string;
  group?: string;
}

export function MultiSelect({
  options,
  value,
  onChange,
  placeholder = 'Izaberite…',
  className,
  allowCustom,
  inputSize = 'md',
}: {
  options: Option[];
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  className?: string;
  allowCustom?: boolean;
  inputSize?: 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  const filtered = useMemo(() => options.filter((o) => matches(q, o.label, o.hint, o.group)), [options, q]);
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <div ref={ref} className={cn('relative', className)}>
      <div
        onClick={() => setOpen(true)}
        className={cn(base, 'flex min-h-9 cursor-text flex-wrap items-center gap-1 py-1', inputSize === 'sm' && 'min-h-8')}
      >
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-200">
            {labelOf(v)}
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggle(v);
              }}
              className="text-brand-400 hover:text-brand-700"
            >
              <X size={11} />
            </button>
          </span>
        ))}
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && allowCustom && q.trim()) {
              e.preventDefault();
              if (!value.includes(q.trim())) onChange([...value, q.trim()]);
              setQ('');
            }
            if (e.key === 'Backspace' && !q && value.length) onChange(value.slice(0, -1));
          }}
          placeholder={value.length ? '' : placeholder}
          className="min-w-[80px] flex-1 bg-transparent py-0.5 text-sm outline-none placeholder:text-slate-400"
        />
      </div>
      {open && (
        <div className="absolute z-50 mt-1 max-h-64 w-full animate-pop overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-panel dark:border-slate-700 dark:bg-slate-900">
          {allowCustom && q.trim() && !options.some((o) => o.value === q.trim()) && (
            <button
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-slate-800"
              onClick={() => {
                onChange([...value, q.trim()]);
                setQ('');
              }}
            >
              Dodaj „{q.trim()}”
            </button>
          )}
          {filtered.length === 0 && !allowCustom && <div className="px-3 py-2 text-xs text-slate-400">Nema rezultata</div>}
          {filtered.map((o) => (
            <button
              key={o.value}
              onClick={() => toggle(o.value)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Checkbox checked={value.includes(o.value)} onChange={() => toggle(o.value)} />
              <span className="flex-1 truncate text-slate-700 dark:text-slate-200">{o.label}</span>
              {o.hint && <span className="text-[11px] text-slate-400">{o.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export type DatePreset = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'custom';
const fmt = (d: Date) => format(d, 'yyyy-MM-dd');
export function presetRange(p: DatePreset): [string, string] | null {
  const t = new Date();
  switch (p) {
    case 'today':
      return [fmt(t), fmt(t)];
    case 'yesterday':
      return [fmt(subDays(t, 1)), fmt(subDays(t, 1))];
    case 'last7':
      return [fmt(subDays(t, 6)), fmt(t)];
    case 'last30':
      return [fmt(subDays(t, 29)), fmt(t)];
    case 'thisMonth':
      return [fmt(startOfMonth(t)), fmt(t)];
    default:
      return null;
  }
}
export const PRESET_LABELS: Record<DatePreset, string> = { today: 'Danas', yesterday: 'Juče', last7: 'Poslednjih 7 dana', last30: 'Poslednjih 30 dana', thisMonth: 'Ovaj mesec', custom: 'Prilagođeno' };

export function DateRangePicker({ from, to, onChange, compact }: { from: string; to: string; onChange: (from: string, to: string) => void; compact?: boolean }) {
  const preset: DatePreset = (Object.keys(PRESET_LABELS) as DatePreset[]).find((p) => {
    const r = presetRange(p);
    return r && r[0] === from && r[1] === to;
  }) ?? 'custom';
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', compact && 'flex-nowrap')}>
      <div className="relative">
        <Calendar size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <select
          value={preset}
          onChange={(e) => {
            const r = presetRange(e.target.value as DatePreset);
            if (r) onChange(r[0], r[1]);
          }}
          className={cn(baseNoW, 'h-8 appearance-none pl-8 pr-6 text-[13px] font-medium')}
        >
          {(Object.keys(PRESET_LABELS) as DatePreset[]).map((p) => (
            <option key={p} value={p} disabled={p === 'custom'}>
              {PRESET_LABELS[p]}
            </option>
          ))}
        </select>
      </div>
      <input type="date" value={from} max={to || undefined} onChange={(e) => onChange(e.target.value, to < e.target.value ? e.target.value : to)} className={cn(baseNoW, 'h-8 w-[142px] px-2 text-[13px]')} />
      <span className="text-xs text-slate-400">–</span>
      <input type="date" value={to} min={from || undefined} onChange={(e) => onChange(from > e.target.value ? e.target.value : from, e.target.value)} className={cn(baseNoW, 'h-8 w-[142px] px-2 text-[13px]')} />
    </div>
  );
}

export const addDaysStr = (s: string, n: number) => fmt(addDays(new Date(s), n));
