import { useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { Dialog as AriaDialog, Heading as AriaHeading, Modal as AriaModal, ModalOverlay as AriaModalOverlay } from 'react-aria-components';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import { cn } from './cn';
import { Button } from './primitives';
import { useToasts } from '@/store/toast';
import { useClickOutside } from './forms';

/*
 * Modal and Drawer are built on React Aria (as Untitled UI's own modals are): focus is trapped inside while open,
 * returns to the trigger on close, Escape / backdrop click close it, and it is announced as a dialog with its title.
 */

const overlayCls = ({ isEntering, isExiting }: { isEntering: boolean; isExiting: boolean }) =>
  cn(
    'fixed inset-0 z-1200 flex min-h-dvh w-full bg-overlay/70 outline-hidden backdrop-blur-[6px]',
    isEntering && 'duration-300 ease-out animate-in fade-in',
    isExiting && 'duration-200 ease-in animate-out fade-out',
  );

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
  if (!open) return null;
  const w = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl', '2xl': 'sm:max-w-6xl' }[size];
  return (
    <AriaModalOverlay isOpen isDismissable onOpenChange={(o) => !o && onClose()} className={(st) => cn(overlayCls(st), 'items-end justify-center sm:items-center sm:p-8')}>
      <AriaModal
        className={({ isEntering, isExiting }) =>
          cn(
            'flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-primary shadow-xl outline-hidden sm:rounded-xl',
            w,
            isEntering && 'duration-300 ease-out animate-in zoom-in-95',
            isExiting && 'duration-200 ease-in animate-out zoom-out-95',
          )
        }
      >
        <AriaDialog className="flex max-h-[inherit] min-h-0 flex-1 flex-col outline-hidden">
          <div className="flex items-start gap-4 px-6 pt-6 pb-5">
            {Icon && <FeaturedIcon icon={Icon} color="gray" theme="modern" size="lg" />}
            <div className="min-w-0 flex-1 pt-0.5">
              <AriaHeading slot="title" className="text-lg font-semibold text-primary">
                {title}
              </AriaHeading>
              {subtitle && <p className="mt-1 text-sm text-tertiary">{subtitle}</p>}
            </div>
            <Button variant="ghost" size="icon" icon={X} onClick={onClose} aria-label="Zatvori" className="-mt-2 -mr-2" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">{children}</div>
          {footer && <div className="flex flex-wrap items-center justify-end gap-3 border-t border-secondary px-6 py-4">{footer}</div>}
        </AriaDialog>
      </AriaModal>
    </AriaModalOverlay>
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
  if (!open) return null;
  const w = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }[width];
  return (
    <AriaModalOverlay isOpen isDismissable onOpenChange={(o) => !o && onClose()} className={(st) => cn(overlayCls(st), 'z-1100 justify-end')}>
      <AriaModal
        className={({ isEntering, isExiting }) =>
          cn(
            'flex h-full w-full flex-col bg-primary shadow-xl outline-hidden',
            w,
            isEntering && 'duration-300 ease-out animate-in slide-in-from-right',
            isExiting && 'duration-200 ease-in animate-out slide-out-to-right',
          )
        }
      >
        <AriaDialog className="flex h-full min-h-0 flex-col outline-hidden">
          <div className="flex items-start gap-3 border-b border-secondary px-6 py-5">
            <div className="min-w-0 flex-1">
              <AriaHeading slot="title" className="truncate text-lg font-semibold text-primary">
                {title}
              </AriaHeading>
              {subtitle && <div className="mt-1 text-sm text-tertiary">{subtitle}</div>}
            </div>
            {headerExtra}
            <Button variant="ghost" size="icon" icon={X} onClick={onClose} aria-label="Zatvori" className="-mt-1.5 -mr-2" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          {footer && <div className="flex items-center justify-end gap-3 border-t border-secondary px-6 py-4">{footer}</div>}
        </AriaDialog>
      </AriaModal>
    </AriaModalOverlay>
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
            'absolute z-900 min-w-[200px] animate-pop rounded-lg bg-primary py-1 shadow-lg ring-1 ring-secondary_alt',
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
      type="button"
      onClick={onClick}
      className={cn(
        'mx-1.5 flex w-[calc(100%-12px)] items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm font-semibold transition duration-100 ease-linear outline-brand focus-visible:outline-2 focus-visible:-outline-offset-2',
        danger ? 'text-error-primary hover:bg-error-primary' : 'text-secondary hover:bg-primary_hover hover:text-secondary_hover',
        active && 'bg-active text-secondary_hover',
      )}
    >
      {Icon && <Icon size={16} className={cn('shrink-0', danger ? 'text-fg-error-secondary' : 'text-fg-quaternary')} aria-hidden />}
      <span className="flex-1 truncate">{children}</span>
      {hint && <span className="text-xs font-medium text-quaternary">{hint}</span>}
    </button>
  );
}

const toastIcon = { success: CheckCircle2, error: XCircle, info: Info, warning: AlertTriangle };
const toastColor = { success: 'success', error: 'error', info: 'brand', warning: 'warning' } as const;

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return createPortal(
    <div role="region" aria-label="Obaveštenja" aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-1500 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-3">
      {toasts.map((t) => {
        const I = toastIcon[t.tone];
        return (
          <div key={t.id} role={t.tone === 'error' ? 'alert' : 'status'} className="pointer-events-auto flex animate-slide-in-right items-start gap-4 rounded-xl bg-primary_alt p-4 shadow-lg ring-1 ring-secondary_alt">
            <FeaturedIcon icon={I} color={toastColor[t.tone]} theme="outline" size="md" />
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="text-sm font-semibold text-secondary">{t.title}</div>
              {t.description && <div className="mt-1 text-sm text-tertiary">{t.description}</div>}
            </div>
            <Button variant="ghost" size="icon-sm" icon={X} onClick={() => dismiss(t.id)} aria-label="Zatvori obaveštenje" className="-mt-1 -mr-1" />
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
      <p className="text-sm text-tertiary">{req.description}</p>
    </Modal>
  );
}
