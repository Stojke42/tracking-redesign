import type { InventoryItem } from '@/types';

export const SET_SEASONS = ['Letnji', 'Zimski', 'Celogodišnji'] as const;
export type SetSeason = (typeof SET_SEASONS)[number];

export const SET_SEASON_META: Record<string, { label: string; tone: 'blue' | 'amber' | 'green'; short: string }> = {
  Zimski: { label: 'Zimski', tone: 'blue', short: 'Z' },
  Letnji: { label: 'Letnji', tone: 'amber', short: 'L' },
  Celogodišnji: { label: 'Celogodišnji', tone: 'green', short: 'C' },
};

/** Status labels for sets: a set is either on a vehicle or off it. */
export const SET_STATUS_LABELS: Record<string, { label: string; tone: 'green' | 'slate' }> = {
  mounted: { label: 'Montiran', tone: 'green' },
  stored: { label: 'Demontiran', tone: 'slate' },
};

export const MIN_TREAD = { Zimska: 4, Letnja: 3, Celogodišnja: 3 } as Record<string, number>;

export const isTire = (i: InventoryItem) => i.category === 'tires';
export const isTireSet = (i: InventoryItem) => i.category === 'tire_sets';

export function tiresOfSet(inv: InventoryItem[], setId: string) {
  return inv.filter((i) => i.category === 'tires' && i.setId === setId);
}

/**
 * Keeps tires and sets consistent after any change:
 * - a set without a vehicle can't be mounted;
 * - a vehicle has at most one mounted set (the one just changed wins, the others are demounted);
 * - a tire in a set follows the set (vehicle + mounted/stored); a tire without a set is on stock or written off.
 */
export function normalizeTires(inv: InventoryItem[], changedId?: string, user = ''): InventoryItem[] {
  if (!inv.some((i) => i.category === 'tires' || i.category === 'tire_sets')) return inv;
  const now = new Date().toISOString();
  const sets = new Map<string, InventoryItem>();
  const mountedOn = new Map<string, string>();
  const changed = changedId ? inv.find((i) => i.id === changedId && i.category === 'tire_sets' && i.status === 'mounted' && i.vehicleId) : null;
  if (changed) mountedOn.set(changed.vehicleId!, changed.id);

  const out = inv.map((i) => {
    if (i.category !== 'tire_sets') return i;
    let next = i;
    if (i.status !== 'mounted' && i.status !== 'stored') next = { ...next, status: 'stored' };
    if (next.status === 'mounted' && !next.vehicleId) next = { ...next, status: 'stored' };
    if (next.status === 'mounted' && next.vehicleId) {
      const owner = mountedOn.get(next.vehicleId);
      if (owner && owner !== next.id) {
        next = { ...next, status: 'stored', history: [...next.history, { date: now, action: 'demounted', vehicleId: next.vehicleId, note: 'Demontiran – na vozilo je montiran drugi komplet', user }] };
      } else mountedOn.set(next.vehicleId, next.id);
    }
    sets.set(next.id, next);
    return next;
  });

  return out.map((i) => {
    if (i.category !== 'tires') return i;
    const set = i.setId ? sets.get(i.setId) : undefined;
    if (set) {
      const status = set.status === 'mounted' ? 'mounted' : 'stored';
      if (i.vehicleId === set.vehicleId && i.status === status && i.customerId === set.customerId) return i;
      return { ...i, vehicleId: set.vehicleId, status, customerId: set.customerId };
    }
    const status = i.status === 'disposed' ? 'disposed' : 'stock';
    if (i.setId == null && i.vehicleId === null && i.status === status) return i;
    return { ...i, setId: null, vehicleId: null, status };
  });
}
