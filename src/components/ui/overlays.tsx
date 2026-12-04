import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from './cn';
import { Button } from './primitives';
import { useToasts } from '@/store/toast';
import { useClickOutside } from './forms';

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  icon: Icon,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  icon?: typeof Info;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', '2xl': 'max-w-6xl' }[size];
  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 animate-fade-in bg-slate-950/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cn('relative flex max-h-[92vh] w-full animate-pop flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl dark:bg-slate-900 sm:rounded-2xl', w)}>
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          {Icon && (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
              <Icon size={18} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="icon-sm" icon={X} onClick={onClose} aria-label="Zatvori" />
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = 'md',
  headerExtra,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: 'sm' | 'md' | 'lg' | 'xl';
  headerExtra?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }[width];
  return createPortal(
    <div className="fixed inset-0 z-[1100] flex justify-end">
      <div className="absolute inset-0 animate-fade-in bg-slate-950/40" onClick={onClose} />
      <aside className={cn('relative flex h-full w-full animate-slide-in-right flex-col bg-white shadow-2xl dark:bg-slate-900', w)}>
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
            {subtitle && <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</div>}
          </div>
          {headerExtra}
          <Button variant="ghost" size="icon-sm" icon={X} onClick={onClose} aria-label="Zatvori" />
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3 dark:border-slate-800">{footer}</div>}
      </aside>
    </div>,
    document.body,
  );
}

export function Popover({
  trigger,
  children,
  align = 'left',
  className,
  open: controlled,
  onOpenChange,
  side = 'bottom',
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: 'left' | 'right';
  className?: string;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
  side?: 'bottom' | 'top' | 'left';
}) {
  const [inner, setInner] = useState(false);
  const open = controlled ?? inner;
  const setOpen = (v: boolean) => (onOpenChange ? onOpenChange(v) : setInner(v));
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen(!open) })}
      {open && (
        <div
          className={cn(
            'absolute z-[900] min-w-[200px] animate-pop rounded-xl border border-slate-200 bg-white p-1.5 shadow-panel dark:border-slate-700 dark:bg-slate-900',
            side === 'bottom' && 'top-full mt-1.5',
            side === 'top' && 'bottom-full mb-1.5',
            side === 'left' && 'right-full top-0 mr-2',
            side !== 'left' && (align === 'right' ? 'right-0' : 'left-0'),
            className,
          )}
        >
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ icon: Icon, children, onClick, danger, active, hint }: { icon?: typeof Info; children: ReactNode; onClick?: () => void; danger?: boolean; active?: boolean; hint?: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition',
        danger ? 'text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800',
        active && 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-200',
      )}
    >
      {Icon && <Icon size={15} className="shrink-0 opacity-70" />}
      <span className="flex-1 truncate">{children}</span>
      {hint && <span className="text-[11px] text-slate-400">{hint}</span>}
    </button>
  );
}

const toastIcon = { success: CheckCircle2, error: XCircle, info: Info, warning: AlertTriangle };
const toastColor = { success: 'text-emerald-500', error: 'text-red-500', info: 'text-brand-500', warning: 'text-amber-500' };

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return createPortal(
    <div className="pointer-events-none fixed bottom-4 right-4 z-[1500] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
      {toasts.map((t) => {
        const I = toastIcon[t.tone];
        return (
          <div key={t.id} className="pointer-events-auto flex animate-slide-in-right items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-panel dark:border-slate-700 dark:bg-slate-900">
            <I size={18} className={cn('mt-0.5 shrink-0', toastColor[t.tone])} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">{t.title}</div>
              {t.description && <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t.description}</div>}
            </div>
            <button onClick={() => dismiss(t.id)} className="text-slate-400 hover:text-slate-600">
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}

export function ConfirmHost() {
  const req = useToasts((s) => s.confirmReq);
  const setConfirm = useToasts((s) => s.setConfirm);
  if (!req) return null;
  const close = (v: boolean) => {
    req.resolve(v);
    setConfirm(null);
  };
  return (
    <Modal
      open
      onClose={() => close(false)}
      size="sm"
      icon={AlertTriangle}
      title={req.title}
      footer={
        <>
          <Button variant="outline" onClick={() => close(false)}>
            Otkaži
          </Button>
          <Button variant={req.tone === 'primary' ? 'primary' : 'danger'} onClick={() => close(true)}>
            {req.confirmLabel ?? 'Potvrdi'}
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">{req.description}</p>
    </Modal>
  );
}
