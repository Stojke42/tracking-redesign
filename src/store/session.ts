import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MapLayerKey } from '@/types';

interface SessionState {
  userId: string | null;
  theme: 'light' | 'dark';
  sidebarExpanded: boolean;
  activeCustomerId: string; // 'all' or customer id (SuperAdmin only)
  mapLayer: MapLayerKey | 'auto';
  login: (userId: string) => void;
  logout: () => void;
  setTheme: (t: 'light' | 'dark') => void;
  toggleSidebar: () => void;
  setSidebar: (v: boolean) => void;
  setActiveCustomer: (id: string) => void;
  setMapLayer: (l: MapLayerKey | 'auto') => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      userId: null,
      theme: 'light',
      sidebarExpanded: false,
      activeCustomerId: 'all',
      mapLayer: 'auto',
      login: (userId) => set({ userId, activeCustomerId: 'all' }),
      logout: () => set({ userId: null }),
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((s) => ({ sidebarExpanded: !s.sidebarExpanded })),
      setSidebar: (sidebarExpanded) => set({ sidebarExpanded }),
      setActiveCustomer: (activeCustomerId) => set({ activeCustomerId }),
      setMapLayer: (mapLayer) => set({ mapLayer }),
    }),
    { name: 'stfleet-session-v1' },
  ),
);
