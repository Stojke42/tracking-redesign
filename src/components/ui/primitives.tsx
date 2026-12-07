import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';
import { styles as uuiButton } from '@/components/base/buttons/button';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import { cn } from './cn';
import { initials } from '@/lib/format';

/*
 * Shared primitives, styled with the Untitled UI design system.
 * The props stay the same as before so every page keeps working; only the look and the accessibility changed.
 */

type Variant = 'primary' | 'navy' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
type Size = 'xs' | 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm';

const variantToUui: Record<Variant, keyof typeof uuiButton.colors> = {
  primary: 'primary',
  navy: 'primary',
  secondary: 'secondary',
  outline: 'secondary',
  ghost: 'tertiary',
  danger: 'primary-destructive',
  success: 'primary',
};
const sizeToUui: Record<Size, keyof typeof uuiButton.sizes> = { xs: 'xs', sm: 'xs', md: 'sm', lg: 'lg', icon: 'sm', 'icon-sm': 'xs' };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, loading, className, children, disabled, ...rest },
  ref,
) {
  const iconOnly = (Icon || loading) && !children && !IconRight;
  const uuiSize = sizeToUui[size];
  const iconCls = cn(uuiButton.common.icon, uuiSize === 'xs' || uuiSize === 'sm' ? 'size-4' : 'size-5');
  // Icon-only buttons always get an accessible name: aria-label, falling back to the tooltip title.
  const ariaLabel = rest['aria-label'] ?? (iconOnly && typeof rest.title === 'string' ? rest.title : undefined);
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled || loading}
      data-icon-only={iconOnly ? true : undefined}
      data-loading={loading ? true : undefined}
      aria-busy={loading || undefined}
      {...rest}
      aria-label={ariaLabel}
      className={cn(
        uuiButton.common.root,
        uuiButton.sizes[uuiSize].root,
        uuiButton.colors[variantToUui[variant]].root,
        variant === 'success' && 'bg-success-solid hover:bg-success-solid',
        size === 'icon' && 'size-9 p-0',
        size === 'icon-sm' && 'size-8 p-0',
        className,
      )}
    >
      {loading ? <Loader2 data-icon className={cn(iconCls, 'animate-spin')} /> : Icon ? <Icon data-icon className={iconCls} /> : null}
      {children && <span data-text className="px-0.5">{children}</span>}
      {IconRight && <IconRight data-icon className={iconCls} />}
    </button>
  );
});

export type Tone = 'slate' | 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'cyan' | 'navy';
const tones: Record<Tone, string> = {
  slate: 'bg-utility-neutral-50 text-utility-neutral-700 ring-utility-neutral-200',
  blue: 'bg-utility-blue-50 text-utility-blue-700 ring-utility-blue-200',
  green: 'bg-utility-green-50 text-utility-green-700 ring-utility-green-200',
  amber: 'bg-utility-amber-50 text-utility-amber-700 ring-utility-amber-200',
  red: 'bg-utility-red-50 text-utility-red-700 ring-utility-red-200',
  violet: 'bg-utility-purple-50 text-utility-purple-700 ring-utility-purple-200',
  cyan: 'bg-utility-sky-50 text-utility-sky-700 ring-utility-sky-200',
  navy: 'bg-utility-brand-50 text-utility-brand-700 ring-utility-brand-200',
};
export function Badge({ tone = 'slate', children, dot, className, icon: Icon }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string; icon?: LucideIcon }) {
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset', tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {Icon && <Icon size={12} aria-hidden />}
      {children}
    </span>
  );
}

export function Card({ children, className, padded = true, ...rest }: { children: ReactNode; className?: string; padded?: boolean } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('rounded-xl bg-primary shadow-xs ring-1 ring-secondary ring-inset', padded && 'p-5', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, actions, icon: Icon }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {Icon && <FeaturedIcon icon={Icon} color="gray" theme="modern" size="md" />}
        <div className="min-w-0">
          <h3 className="truncate text-md font-semibold text-primary">{title}</h3>
          {subtitle && <p className="truncate text-sm text-tertiary">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Avatar({ name, color = '#2b7fff', size = 32, className }: { name: string; color?: string; size?: number; className?: string }) {
  return (
    <div
      role="img"
      aria-label={name}
      className={cn('flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-[0.5px] ring-black/10 ring-inset', className)}
      style={{ width: size, height: size, background: color, fontSize: Math.max(11, size * 0.38) }}
    >
      {initials(name)}
    </div>
  );
}

export function Spinner({ className, size = 18 }: { className?: string; size?: number }) {
  return <Loader2 size={size} className={cn('animate-spin text-fg-brand-primary', className)} aria-label="Učitavanje" />;
}

export function EmptyState({ icon: Icon, title, description, action, className }: { icon: LucideIcon; title: string; description?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <FeaturedIcon icon={Icon} color="gray" theme="modern" size="lg" className="mb-4" />
      <h4 className="text-md font-semibold text-primary">{title}</h4>
      {description && <p className="mt-1 max-w-sm text-sm text-tertiary">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

const statTone: Record<string, 'brand' | 'gray' | 'success' | 'warning' | 'error'> = {
  blue: 'brand',
  green: 'success',
  amber: 'warning',
  red: 'error',
  violet: 'brand',
  slate: 'gray',
  cyan: 'brand',
};

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'blue',
  hint,
  onClick,
  active,
}: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  tone?: 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'slate' | 'cyan';
  hint?: ReactNode;
  onClick?: () => void;
  active?: boolean;
}) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      onClick={onClick}
      {...(onClick ? { type: 'button' as const, 'aria-pressed': active } : {})}
      className={cn(
        'group flex w-full items-center gap-4 rounded-xl bg-primary p-4 text-left shadow-xs ring-1 ring-inset transition duration-100 ease-linear outline-brand focus-visible:outline-2 focus-visible:outline-offset-2',
        active ? 'ring-2 ring-brand' : 'ring-secondary',
        onClick && 'cursor-pointer hover:bg-primary_hover',
      )}
    >
      <FeaturedIcon icon={Icon} color={statTone[tone]} theme="light" size="lg" className="rounded-lg" />
      <div className="min-w-0">
        <div className="truncate text-sm font-medium text-tertiary">{label}</div>
        <div className="text-display-xs font-semibold text-primary">{value}</div>
        {hint && <div className="truncate text-xs text-tertiary">{hint}</div>}
      </div>
    </Comp>
  );
}

export function PageHeader({ title, subtitle, actions, icon: Icon, breadcrumb }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; icon?: LucideIcon; breadcrumb?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 border-b border-secondary pb-5 md:flex-row md:items-end md:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        {Icon && <FeaturedIcon icon={Icon} color="gray" theme="modern" size="lg" className="hidden sm:flex" />}
        <div className="min-w-0">
          {breadcrumb && <div className="mb-1 text-sm text-tertiary">{breadcrumb}</div>}
          <h1 className="truncate text-display-xs font-semibold text-primary">{title}</h1>
          {subtitle && <p className="mt-1 text-md text-tertiary">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  count?: number;
}
export function Tabs<T extends string>({ tabs, value, onChange, className, size = 'md' }: { tabs: TabItem<T>[]; value: T; onChange: (v: T) => void; className?: string; size?: 'sm' | 'md' }) {
  return (
    <div role="tablist" className={cn('scrollbar-hide flex gap-3 overflow-x-auto border-b border-secondary', className)}>
      {tabs.map((t) => {
        const selected = value === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(t.id)}
            className={cn(
              'relative -mb-px flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-1 font-semibold transition duration-100 ease-linear outline-brand focus-visible:outline-2 focus-visible:-outline-offset-2',
              size === 'sm' ? 'pb-2.5 text-sm' : 'pb-3 text-sm',
              selected ? 'border-fg-brand-primary_alt text-brand-secondary' : 'border-transparent text-quaternary hover:border-fg-brand-primary_alt hover:text-brand-secondary',
            )}
          >
            {t.icon && <t.icon size={16} aria-hidden />}
            {t.label}
            {t.count !== undefined && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
                  selected ? 'bg-utility-brand-50 text-utility-brand-700 ring-utility-brand-200' : 'bg-utility-neutral-50 text-utility-neutral-700 ring-utility-neutral-200',
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, className }: { options: { id: T; label: string; icon?: LucideIcon }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="radiogroup" className={cn('inline-flex gap-0.5 rounded-lg bg-secondary_alt p-0.5 ring-1 ring-secondary ring-inset', className)}>
      {options.map((o) => {
        const selected = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(o.id)}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-semibold transition duration-100 ease-linear outline-brand focus-visible:outline-2',
              selected ? 'bg-primary_alt text-secondary shadow-sm ring-1 ring-primary ring-inset' : 'text-quaternary hover:bg-primary_hover hover:text-secondary',
            )}
          >
            {o.icon && <o.icon size={14} aria-hidden />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function KeyValue({ items, cols = 2 }: { items: { label: string; value: ReactNode }[]; cols?: 1 | 2 | 3 | 4 }) {
  const c = { 1: 'grid-cols-1', 2: 'grid-cols-1 sm:grid-cols-2', 3: 'grid-cols-2 lg:grid-cols-3', 4: 'grid-cols-2 lg:grid-cols-4' }[cols];
  return (
    <dl className={cn('grid gap-x-6 gap-y-4', c)}>
      {items.map((it) => (
        <div key={it.label} className="min-w-0">
          <dt className="text-sm text-tertiary">{it.label}</dt>
          <dd className="mt-0.5 truncate text-sm font-medium text-primary">{it.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProgressBar({ value, max = 100, tone = 'blue', className }: { value: number; max?: number; tone?: 'blue' | 'green' | 'amber' | 'red'; className?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const c = { blue: 'bg-fg-brand-primary', green: 'bg-fg-success-secondary', amber: 'bg-fg-warning-secondary', red: 'bg-fg-error-secondary' }[tone];
  return (
    <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className={cn('h-2 w-full overflow-hidden rounded-full bg-quaternary', className)}>
      <div className={cn('h-full rounded-full transition-all duration-500', c)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-tertiary', className)} />;
}
