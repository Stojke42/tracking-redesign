import { useMemo } from 'react';
import { useDb } from '@/store/db';
import { useSession } from '@/store/session';
import { computeScope } from '@/lib/scope';
import { DEMO_USERS, EVENTS, FUEL_EVENTS, ROUTES } from '@/lib/seed';
import { useChecks } from './useChecks';
import { enrichRoutes, type EnrichedRoute } from '@/lib/classification';
import { resolveUser } from '@/lib/account';

export function useCurrentUser() {
  const userId = useSession((s) => s.userId);
  const employees = useDb((s) => s.db.employees);
  const accounts = useDb((s) => s.db.accounts);
  return useMemo(() => resolveUser(DEMO_USERS.find((u) => u.id === userId) ?? null, { employees, accounts } as never), [userId, employees, accounts]);
}

/**
 * Routes driven by the logged-in user, identified by their own RFID card.
 * Available to every role for their own trips – only when a card is assigned.
 */
export function useOwnRoutes(): EnrichedRoute[] {
  const scope = useScope();
  const all = useAllEnrichedRoutes();
  const card = useDb((s) => (scope.employee?.rfidCardId ? s.db.inventory.find((i) => i.id === scope.employee!.rfidCardId) : null));
  return useMemo(() => {
    const e = scope.employee;
    if (!e || !card || card.status !== 'active') return [];
    return all.filter((r) => r.driverId === e.id).sort((a, b) => b.start.localeCompare(a.start));
  }, [scope.employee, card, all]);
}

export function useScope() {
  const db = useDb((s) => s.db);
  const user = useCurrentUser();
  const ac = useSession((s) => s.activeCustomerId);
  return useMemo(() => computeScope(db, user, ac), [db, user, ac]);
}

/** All routes with live classification (geofences + rules + overrides) */
export function useAllEnrichedRoutes(): EnrichedRoute[] {
  const geofences = useDb((s) => s.db.geofences);
  const rules = useDb((s) => s.db.classificationRules);
  const overrides = useDb((s) => s.db.routeTypeOverrides);
  return useMemo(() => enrichRoutes(ROUTES, geofences, rules, overrides), [geofences, rules, overrides]);
}

/** Routes the current user is allowed to see. */
export function useScopedRoutes(): EnrichedRoute[] {
  const scope = useScope();
  const all = useAllEnrichedRoutes();
  return useMemo(() => {
    if (scope.routeDriverFilter) return all.filter((r) => r.driverId === scope.routeDriverFilter);
    if (!scope.can('routes.view')) return [];
    return all.filter((r) => scope.vehicleIds.has(r.vehicleId));
  }, [scope, all]);
}

export function useScopedEvents() {
  const routes = useScopedRoutes();
  const checks = useChecks();
  return useMemo(() => {
    const ids = new Set(routes.map((r) => r.id));
    return [...EVENTS, ...checks.events].filter((e) => ids.has(e.routeId));
  }, [routes, checks]);
}

export function useScopedFuelEvents() {
  const scope = useScope();
  return useMemo(() => {
    if (!scope.can('routes.view')) return [];
    return FUEL_EVENTS.filter((f) => scope.vehicleIds.has(f.vehicleId));
  }, [scope]);
}

/** Quick lookup helpers */
export function useLookups() {
  const db = useDb((s) => s.db);
  return useMemo(() => {
    const vehicles = new Map(db.vehicles.map((v) => [v.id, v]));
    const employees = new Map(db.employees.map((e) => [e.id, e]));
    const groups = new Map(db.groups.map((g) => [g.id, g]));
    const customers = new Map(db.customers.map((c) => [c.id, c]));
    const devices = new Map(db.gpsDevices.map((d) => [d.id, d]));
    const geofences = new Map(db.geofences.map((g) => [g.id, g]));
    const empName = (id: string | null | undefined) => {
      const e = id ? employees.get(id) : null;
      return e ? `${e.firstName} ${e.lastName}` : '—';
    };
    const reg = (id: string | null | undefined) => (id ? vehicles.get(id)?.registration ?? '—' : '—');
    return { vehicles, employees, groups, customers, devices, geofences, empName, reg };
  }, [db]);
}
