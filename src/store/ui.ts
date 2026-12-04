import { create } from 'zustand';
import { format, startOfDay } from 'date-fns';
import type { EventType, RouteType } from '@/types';
import { EVENT_TYPES } from '@/lib/labels';

export interface RouteFilters {
  dateFrom: string;
  dateTo: string;
  timeFrom: string;
  timeTo: string;
  groupId: string;
  driverId: string;
  routeType: '' | RouteType;
  startQuery: string;
  endQuery: string;
  minDistance: string;
  maxDistance: string;
  minDuration: string;
  maxDuration: string;
  minMaxSpeed: string;
  minAvgSpeed: string;
  minFuel: string;
  maxFuel: string;
  eventTypes: EventType[];
  geofenceId: string;
  geofenceMode: 'through' | 'start' | 'end';
  search: string;
  homeOfEmployeeId: string;
}

export const todayStr = () => format(startOfDay(new Date()), 'yyyy-MM-dd');

export const defaultFilters = (): RouteFilters => ({
  dateFrom: todayStr(),
  dateTo: todayStr(),
  timeFrom: '',
  timeTo: '',
  groupId: '',
  driverId: '',
  routeType: '',
  startQuery: '',
  endQuery: '',
  minDistance: '',
  maxDistance: '',
  minDuration: '',
  maxDuration: '',
  minMaxSpeed: '',
  minAvgSpeed: '',
  minFuel: '',
  maxFuel: '',
  eventTypes: [],
  geofenceId: '',
  geofenceMode: 'through',
  search: '',
  homeOfEmployeeId: '',
});

export interface HighlightPoint {
  lat: number;
  lng: number;
  label: string;
  radiusKm?: number;
}

interface UiState {
  selectedVehicleIds: string[];
  vehiclePanelOpen: boolean;
  reportPanelOpen: boolean;
  reportTab: 'routes' | 'events' | 'fuel' | 'search';
  selectedRouteId: string | null;
  cursor: number | null;
  playing: boolean;
  playbackSpeed: number;
  filters: RouteFilters;
  mapToggles: { trails: boolean; geofences: boolean; events: boolean; labels: boolean };
  mapEventTypes: EventType[];
  focusVehicleId: string | null;
  popupVehicleId: string | null;
  highlightRouteIds: string[];
  highlightPoint: HighlightPoint | null;
  highlightEventId: string | null;
  fitNonce: number;
  mobileVehicleSheet: boolean;
  set: (p: Partial<UiState>) => void;
  setFilters: (p: Partial<RouteFilters>) => void;
  resetFilters: () => void;
  toggleVehicle: (id: string) => void;
  setSelected: (ids: string[]) => void;
  selectRoute: (id: string | null) => void;
  fit: () => void;
}

export const useUi = create<UiState>((set) => ({
  selectedVehicleIds: [],
  vehiclePanelOpen: true,
  reportPanelOpen: true,
  reportTab: 'routes',
  selectedRouteId: null,
  cursor: null,
  playing: false,
  playbackSpeed: 8,
  filters: defaultFilters(),
  mapToggles: { trails: true, geofences: true, events: true, labels: true },
  mapEventTypes: EVENT_TYPES,
  focusVehicleId: null,
  popupVehicleId: null,
  highlightRouteIds: [],
  highlightPoint: null,
  highlightEventId: null,
  fitNonce: 0,
  mobileVehicleSheet: false,
  set: (p) => set(p),
  setFilters: (p) => set((s) => ({ filters: { ...s.filters, ...p } })),
  resetFilters: () => set({ filters: defaultFilters() }),
  toggleVehicle: (id) =>
    set((s) => ({
      selectedVehicleIds: s.selectedVehicleIds.includes(id) ? s.selectedVehicleIds.filter((x) => x !== id) : [...s.selectedVehicleIds, id],
    })),
  setSelected: (ids) => set({ selectedVehicleIds: ids }),
  selectRoute: (id) => set({ selectedRouteId: id, cursor: id ? 0 : null, playing: false, highlightEventId: null }),
  fit: () => set((s) => ({ fitNonce: s.fitNonce + 1 })),
}));
