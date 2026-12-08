import { endOfDay, parseISO, startOfDay } from 'date-fns';
import type { RouteFilters } from '@/store/ui';
import type { EnrichedRoute } from './classification';
import { ROUTE_POINTS } from './seed';
import { routeEvents } from '@/hooks/useChecks';
import { pointInPolygon } from './geo';
import { matches } from './format';
import type { Geofence } from '@/types';

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

export function routePassesGeofence(routeId: string, g: Geofence) {
  const pts = ROUTE_POINTS[routeId] ?? [];
  return pts.some((p) => pointInPolygon([p[1], p[2]], g.polygon));
}

export function filterRoutes(
  routes: EnrichedRoute[],
  f: RouteFilters,
  opts: { vehicleIds?: Set<string> | null; geofences: Geofence[]; empName: (id: string) => string; reg: (id: string) => string; ignoreDate?: boolean },
) {
  const from = f.dateFrom ? startOfDay(parseISO(f.dateFrom)).getTime() : -Infinity;
  const to = f.dateTo ? endOfDay(parseISO(f.dateTo)).getTime() : Infinity;
  const gf = f.geofenceId ? opts.geofences.find((g) => g.id === f.geofenceId) : null;
  const homeGf = f.homeOfEmployeeId ? opts.geofences.find((g) => g.type === 'private' && g.employeeId === f.homeOfEmployeeId) : null;
  const num = (s: string) => (s === '' ? null : Number(s));
  const minD = num(f.minDistance), maxD = num(f.maxDistance), minDur = num(f.minDuration), maxDur = num(f.maxDuration);
  const minMax = num(f.minMaxSpeed), minAvg = num(f.minAvgSpeed), minFuel = num(f.minFuel), maxFuel = num(f.maxFuel);
  const tf = f.timeFrom ? minutesOf(f.timeFrom) : null;
  const tt = f.timeTo ? minutesOf(f.timeTo) : null;

  return routes.filter((r) => {
    if (opts.vehicleIds && !opts.vehicleIds.has(r.vehicleId)) return false;
    const st = new Date(r.start);
    if (!opts.ignoreDate && (st.getTime() < from || st.getTime() > to)) return false;
    if (tf !== null || tt !== null) {
      const m = st.getHours() * 60 + st.getMinutes();
      if (tf !== null && m < tf) return false;
      if (tt !== null && m > tt) return false;
    }
    if (f.groupId && r.groupId !== f.groupId) return false;
    if (f.driverId && r.driverId !== f.driverId) return false;
    if (f.routeType && r.type !== f.routeType) return false;
    if (f.startQuery && !matches(f.startQuery, r.startAddress, r.startGeofence?.name)) return false;
    if (f.endQuery && !matches(f.endQuery, r.endAddress, r.endGeofence?.name)) return false;
    if (minD !== null && r.distanceKm < minD) return false;
    if (maxD !== null && r.distanceKm > maxD) return false;
    if (minDur !== null && r.durationMin < minDur) return false;
    if (maxDur !== null && r.durationMin > maxDur) return false;
    if (minMax !== null && r.maxSpeed < minMax) return false;
    if (minAvg !== null && r.avgSpeed < minAvg) return false;
    if (minFuel !== null && r.fuelUsed < minFuel) return false;
    if (maxFuel !== null && r.fuelUsed > maxFuel) return false;
    if (f.eventTypes.length) {
      const evs = routeEvents(r.id);
      if (!evs.some((e) => f.eventTypes.includes(e.type))) return false;
    }
    if (gf) {
      if (f.geofenceMode === 'start' && !pointInPolygon([r.startLat, r.startLng], gf.polygon)) return false;
      if (f.geofenceMode === 'end' && !pointInPolygon([r.endLat, r.endLng], gf.polygon)) return false;
      if (f.geofenceMode === 'through' && !routePassesGeofence(r.id, gf)) return false;
    }
    if (homeGf && !routePassesGeofence(r.id, homeGf)) return false;
    if (f.search && !matches(f.search, opts.reg(r.vehicleId), opts.empName(r.driverId), r.startAddress, r.endAddress)) return false;
    return true;
  });
}

export function activeFilterCount(f: RouteFilters) {
  let n = 0;
  const keys: (keyof RouteFilters)[] = ['timeFrom', 'timeTo', 'groupId', 'driverId', 'routeType', 'startQuery', 'endQuery', 'minDistance', 'maxDistance', 'minDuration', 'maxDuration', 'minMaxSpeed', 'minAvgSpeed', 'minFuel', 'maxFuel', 'geofenceId', 'homeOfEmployeeId'];
  for (const k of keys) if (f[k]) n++;
  if (f.eventTypes.length) n++;
  return n;
}
