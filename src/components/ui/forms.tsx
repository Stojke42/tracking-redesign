import { forwardRef, useCallback, useEffect, useMemo, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Calendar, Check, ChevronDown, Search, X } from 'lucide-react';
import { addDays, format, startOfMonth, subDays } from 'date-fns';
import { parseDate, parseTime, type CalendarDate } from '@internationalized/date';
import {
  Button as AriaButton,
  DateInput as AriaDateInput,
  DatePicker as AriaDatePicker,
  DateSegment as AriaDateSegment,
  Dialog as AriaDialog,
  Group as AriaGroup,
  Popover as AriaPopover,
  TimeField as AriaTimeField,
} from 'react-aria-components';
import { Calendar as UuiCalendar } from '@/components/application/date-picker/calendar';
import { cn } from './cn';
import { matches } from '@/lib/format';

// Untitled UI input field style
const baseNoW =
  'rounded-lg border-0 bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder transition duration-100 ease-linear focus:outline-hidden focus:ring-2 focus:ring-brand disabled:cursor-not-allowed disabled:bg-disabled_subtle disabled:text-disabled disabled:ring-disabled';
const base = `w-full ${baseNoW}`;

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { icon?: typeof Search; invalid?: boolean; inputSize?: 'sm' | 'md' }>(
  function Input({ className, icon: Icon, invalid, inputSize = 'md', ...rest }, ref) {
    // Date and time fields use React Aria so they follow the app locale (dd.mm.yyyy, 24h) instead of the browser's.
    if (rest.type === 'date' || rest.type === 'time') {
      const emit = (v: string) => rest.onChange?.({ target: { value: v }, currentTarget: { value: v } } as unknown as React.ChangeEvent<HTMLInputElement>);
      const common = {
        value: String(rest.value ?? ''),
        onValueChange: emit,
        invalid,
        disabled: rest.disabled,
        label: (rest['aria-label'] as string | undefined) ?? (rest.type === 'date' ? 'Datum' : 'Vreme'),
        size: inputSize,
        className,
      };
      return rest.type === 'date' ? <DateField {...common} min={rest.min as string} max={rest.max as string} /> : <TimeInput {...common} />;
    }
    return (
      <div className="relative w-full">
        {Icon && <Icon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-quaternary" aria-hidden />}
        <input
          ref={ref}
          className={cn(base, inputSize === 'sm' ? 'h-8' : 'h-10', Icon && 'pl-9', invalid && 'ring-error_subtle focus:ring-error', className)}
          aria-invalid={invalid || undefined}
          {...rest}
        />
      </div>
    );
  },
);

const segmentCls =
  'rounded px-px tabular-nums text-primary caret-transparent outline-hidden focus:bg-brand-solid focus:text-white data-placeholder:text-placeholder data-[type=literal]:px-0';
const safeDate = (v?: string): CalendarDate | null => {
  try {
    return v ? parseDate(v.slice(0, 10)) : null;
  } catch {
    return null;
  }
};

interface FieldControlProps {
  value: string;
  onValueChange: (v: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  label: string;
  size?: 'sm' | 'md';
  className?: string;
}

/** Localized date field (yyyy-MM-dd string in/out) with an Untitled UI calendar popover. */
export function DateField({ value, onValueChange, min, max, invalid, disabled, label, size = 'md', className }: FieldControlProps & { min?: string; max?: string }) {
  return (
    <AriaDatePicker
      aria-label={label}
      value={safeDate(value)}
      minValue={safeDate(min) ?? undefined}
      maxValue={safeDate(max) ?? undefined}
      isInvalid={invalid}
      isDisabled={disabled}
      onChange={(d) => onValueChange(d ? d.toString() : '')}
      className={cn('w-full', className)}
    >
      <AriaGroup
        className={cn(
          baseNoW,
          'flex items-center gap-1 pr-1 focus-within:ring-2 focus-within:ring-brand',
          size === 'sm' ? 'h-8' : 'h-10',
          invalid && 'ring-error_subtle focus-within:ring-error',
        )}
      >
        <AriaDateInput className="flex flex-1 text-sm">{(seg) => <AriaDateSegment segment={seg} className={segmentCls} />}</AriaDateInput>
        <AriaButton aria-label="Otvori kalendar" className="rounded-md p-1 text-fg-quaternary outline-brand hover:bg-primary_hover hover:text-fg-quaternary_hover focus-visible:outline-2">
          <Calendar size={16} aria-hidden />
        </AriaButton>
      </AriaGroup>
      <AriaPopover offset={6} placement="bottom start" className="z-1300">
        <AriaDialog aria-label={label} className="rounded-xl bg-primary px-6 py-5 shadow-xl ring-1 ring-secondary_alt outline-hidden">
          <UuiCalendar />
        </AriaDialog>
      </AriaPopover>
    </AriaDatePicker>
  );
}

/** Localized 24h time field (HH:mm string in/out). */
export function TimeInput({ value, onValueChange, invalid, disabled, label, size = 'md', className }: FieldControlProps) {
  let parsed = null;
  try {
    parsed = value ? parseTime(value) : null;
  } catch {
    parsed = null;
  }
  return (
    <AriaTimeField
      aria-label={label}
      value={parsed}
      hourCycle={24}
      isInvalid={invalid}
      isDisabled={disabled}
      onChange={(t) => onValueChange(t ? `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}` : '')}
      className={cn('w-full', className)}
    >
      <AriaDateInput
        className={cn(baseNoW, 'flex items-center text-sm focus-within:ring-2 focus-within:ring-brand', size === 'sm' ? 'h-8' : 'h-10', invalid && 'ring-error_subtle')}
      >
        {(seg) => <AriaDateSegment segment={seg} className={segmentCls} />}
      </AriaDateInput>
    </AriaTimeField>
  );
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn(base, 'min-h-[80px] py-2.5', className)} {...rest} />;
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
      <select ref={ref} className={cn(base, 'appearance-none pr-8', inputSize === 'sm' ? 'h-8' : 'h-10', otherCls)} {...rest}>
        {children}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-quaternary" aria-hidden />
    </div>
  );
});

export function Field({ label, hint, error, children, required, className }: { label: string; hint?: string; error?: string | null; children: ReactNode; required?: boolean; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-sm font-medium text-secondary">
        {label}
        {required && <span className="ml-0.5 text-brand-tertiary" aria-hidden>*</span>}
      </span>
      {children}
      {error ? <span role="alert" className="mt-1.5 block text-sm text-error-primary">{error}</span> : hint ? <span className="mt-1.5 block text-sm text-tertiary">{hint}</span> : null}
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
          'flex size-4 shrink-0 items-center justify-center rounded ring-1 ring-inset transition duration-100 ease-linear outline-brand focus-visible:outline-2 focus-visible:outline-offset-2',
          checked || indeterminate ? 'bg-brand-solid text-white ring-bg-brand-solid' : 'bg-primary ring-primary',
        )}
      >
        {indeterminate ? <span className="h-0.5 w-2 rounded-sm bg-white" /> : checked ? <Check size={12} strokeWidth={3} aria-hidden /> : null}
      </span>
      {label && <span className="text-sm font-medium text-secondary">{label}</span>}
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
        // Untitled UI toggle: the thumb sits in a padded flex track (no absolute positioning, so it can't drift out).
        className={cn(
          'inline-flex shrink-0 cursor-pointer items-center justify-start rounded-full p-0.5 transition duration-150 ease-linear outline-brand focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed',
          size === 'sm' ? 'h-4 w-7' : 'h-5 w-9',
          checked ? 'bg-brand-solid hover:bg-brand-solid_hover' : 'bg-tertiary hover:bg-quaternary',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'block rounded-full bg-fg-white shadow-sm transition-transform duration-150 ease-in-out',
            size === 'sm' ? 'size-3' : 'size-4',
            checked ? (size === 'sm' ? 'translate-x-3' : 'translate-x-4') : 'translate-x-0',
          )}
        />
      </button>
      {label && <span className="text-sm font-medium text-secondary">{label}</span>}
    </label>
  );
}

export function useClickOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void, active = true) {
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
  const close = useCallback(() => {
    setOpen(false);
    setQ('');
  }, []);
  useClickOutside(ref, close, open);
  const filtered = useMemo(() => options.filter((o) => matches(q, o.label, o.hint, o.group)), [options, q]);
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <div ref={ref} className={cn('relative', className)}>
      <div
        onClick={() => setOpen(true)}
        className={cn(base, 'flex min-h-10 cursor-text flex-wrap items-center gap-1 py-1.5', inputSize === 'sm' && 'min-h-8 py-1')}
      >
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-md bg-primary px-1.5 py-0.5 text-xs font-medium text-secondary ring-1 ring-primary ring-inset">
            {labelOf(v)}
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggle(v);
              }}
              type="button"
              aria-label={`Ukloni ${labelOf(v)}`}
              className="rounded-sm text-fg-quaternary hover:text-fg-quaternary_hover"
            >
              <X size={12} />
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
            if (e.key === 'Escape') close();
          }}
          placeholder={value.length ? '' : placeholder}
          className="min-w-[80px] flex-1 bg-transparent py-0.5 text-sm text-primary outline-hidden placeholder:text-placeholder"
        />
      </div>
      {open && (
        <div className="absolute z-50 mt-1 max-h-64 w-full animate-pop overflow-auto rounded-lg bg-primary py-1 shadow-lg ring-1 ring-secondary_alt">
          {allowCustom && q.trim() && !options.some((o) => o.value === q.trim()) && (
            <button
              className="mx-1.5 flex w-[calc(100%-12px)] items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm font-medium text-brand-secondary hover:bg-primary_hover"
              onClick={() => {
                onChange([...value, q.trim()]);
                setQ('');
              }}
            >
              Dodaj „{q.trim()}”
            </button>
          )}
          {filtered.length === 0 && !allowCustom && <div className="px-3 py-2 text-sm text-tertiary">Nema rezultata</div>}
          {filtered.map((o) => (
            <button
              key={o.value}
              onClick={() => toggle(o.value)}
              className="mx-1.5 flex w-[calc(100%-12px)] items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-primary_hover"
            >
              <Checkbox checked={value.includes(o.value)} onChange={() => toggle(o.value)} />
              <span className="flex-1 truncate font-medium text-primary">{o.label}</span>
              {o.hint && <span className="text-sm text-tertiary">{o.hint}</span>}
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
        <Calendar size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-quaternary" aria-hidden />
        <select
          aria-label="Period"
          value={preset}
          onChange={(e) => {
            const r = presetRange(e.target.value as DatePreset);
            if (r) onChange(r[0], r[1]);
          }}
          className={cn(baseNoW, 'h-9 appearance-none pl-9 pr-8 font-semibold text-secondary')}
        >
          {(Object.keys(PRESET_LABELS) as DatePreset[]).map((p) => (
            <option key={p} value={p} disabled={p === 'custom'}>
              {PRESET_LABELS[p]}
            </option>
          ))}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-quaternary" aria-hidden />
      </div>
      <DateField label="Od datuma" size="sm" className="h-9 w-[136px] *:h-9" value={from} max={to || undefined} onValueChange={(v) => v && onChange(v, to < v ? v : to)} />
      <span className="text-sm text-tertiary" aria-hidden>–</span>
      <DateField label="Do datuma" size="sm" className="h-9 w-[136px] *:h-9" value={to} min={from || undefined} onValueChange={(v) => v && onChange(from > v ? v : from, v)} />
    </div>
  );
}

export const addDaysStr = (s: string, n: number) => fmt(addDays(new Date(s), n));
