import { create } from 'zustand';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';
export interface Toast {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
}
interface ConfirmRequest {
  title: string;
  description?: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  resolve: (v: boolean) => void;
}

interface ToastState {
  toasts: Toast[];
  confirmReq: ConfirmRequest | null;
  push: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;
  setConfirm: (c: ConfirmRequest | null) => void;
}

let n = 1;
export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  confirmReq: null,
  push: (t) => {
    const id = n++;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { ...t, id }] }));
    setTimeout(() => get().dismiss(id), t.tone === 'error' ? 6000 : 4200);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
  setConfirm: (confirmReq) => set({ confirmReq }),
}));

export const toast = {
  success: (title: string, description?: string) => useToasts.getState().push({ title, description, tone: 'success' }),
  error: (title: string, description?: string) => useToasts.getState().push({ title, description, tone: 'error' }),
  info: (title: string, description?: string) => useToasts.getState().push({ title, description, tone: 'info' }),
  warning: (title: string, description?: string) => useToasts.getState().push({ title, description, tone: 'warning' }),
};

export function confirmDialog(opts: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => useToasts.getState().setConfirm({ ...opts, resolve }));
}
