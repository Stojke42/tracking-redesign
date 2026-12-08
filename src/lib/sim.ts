import type { Database, GpsDevice, Vehicle, VehicleLive } from '@/types';
import { ROUTES, ROUTE_POINTS } from './seed';
import { bearing, haversine, type LatLng } from './geo';

interface SimPath {
  pts: LatLng[];
  cum: number[]; // cumulative km
  length: number;
  baseSpeed: number;
  phase: number;
}

/** Vehicles that drive around in the live demo. */
export const MOVING_IDS = new Set(['v1', 'v2', 'v4', 'v8', 'v9', 'v13', 'v14', 'v16', 'v23', 'v24', 'v28', 'v29', 'v33', 'v37', 'v34']);
const IDLE_IDS = new Set(['v18', 'v30']);

const pathCache = new Map<string, SimPath | null>();
const T0 = Date.now();

function lastRouteOf(vehicleId: string) {
  const now = Date.now();
  let best: (typeof ROUTES)[number] | null = null;
  for (const r of ROUTES) {
    if (r.vehicleId !== vehicleId) continue;
    if (new Date(r.end).getTime() > now) continue;
    if (!best || r.end > best.end) best = r;
  }
  return best;
}

function longestRecentRoute(vehicleId: string) {
  const list = ROUTES.filter((r) => r.vehicleId === vehicleId && (ROUTE_POINTS[r.id]?.length ?? 0) >= 10);
  list.sort((a, b) => b.distanceKm - a.distanceKm);
  return list[0] ?? null;
}

function getPath(vehicleId: string): SimPath | null {
  if (pathCache.has(vehicleId)) return pathCache.get(vehicleId)!;
  const r = longestRecentRoute(vehicleId);
  if (!r) {
    pathCache.set(vehicleId, null);
    return null;
  }
  const pts = ROUTE_POINTS[r.id].map((p) => [p[1], p[2]] as LatLng);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + haversine(pts[i - 1], pts[i]));
  const n = Number(vehicleId.slice(1));
  const path: SimPath = { pts, cum, length: cum[cum.length - 1], baseSpeed: Math.min(92, Math.max(38, r.avgSpeed)), phase: ((n * 0.137) % 1) };
  pathCache.set(vehicleId, path);
  return path;
}

function sample(path: SimPath, dd: number): { p: LatLng; heading: number } {
  const L = path.length;
  let d = ((dd % (2 * L)) + 2 * L) % (2 * L);
  const forward = d <= L;
  if (!forward) d = 2 * L - d;
  let i = 1;
  while (i < path.cum.length - 1 && path.cum[i] < d) i++;
  const a = path.pts[i - 1];
  const b = path.pts[i];
  const seg = path.cum[i] - path.cum[i - 1] || 1;
  const t = Math.min(1, Math.max(0, (d - path.cum[i - 1]) / seg));
  const p: LatLng = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const h = forward ? bearing(a, b) : bearing(b, a);
  return { p, heading: h };
}

const fallbackPos: Record<string, LatLng> = { c1: [45.8045, 19.619], c2: [45.278, 19.812], c3: [46.268, 20.13], c4: [45.7742, 19.1122] };

export function computeLive(db: Database, now: number, simSpeed = 1): Record<string, VehicleLive> {
  const out: Record<string, VehicleLive> = {};
  const devById = new Map<string, GpsDevice>(db.gpsDevices.map((d) => [d.id, d]));
  const elapsed = ((now - T0) / 1000) * simSpeed;
  for (const v of db.vehicles) out[v.id] = liveFor(v, v.gpsDeviceId ? devById.get(v.gpsDeviceId) ?? null : null, now, elapsed);
  return out;
}

function liveFor(v: Vehicle, dev: GpsDevice | null, now: number, elapsed: number): VehicleLive {
  const n = Number(v.id.slice(1)) || 1;
  const heavy = v.type === 'truck' || v.type === 'bus';
  const last = lastRouteOf(v.id);
  const basePos: LatLng = last ? [last.endLat, last.endLng] : fallbackPos[v.customerId] ?? [45.8152, 19.6318];
  const baseFuel = last ? last.fuelEnd : v.tankCapacity * 0.6;
  const common = {
    vehicleId: v.id,
    odometer: v.odometer,
    battery: 4.05 + ((n * 7) % 10) / 100,
    din: [false, false, false, false],
    dout: [!!(v.immobilizer && v.immobilizerActive), false],
    trail: [] as LatLng[],
  };
  if (!dev || v.status !== 'active') {
    return { ...common, lat: basePos[0], lng: basePos[1], heading: 0, speed: 0, ignition: false, rpm: 0, fuel: baseFuel, state: 'nogps', lastUpdate: 0, parkedSince: null, extVoltage: 0, battery: 0, gsm: 0, satellites: 0 };
  }
  if (dev.status === 'offline') {
    return {
      ...common, lat: basePos[0], lng: basePos[1], heading: 0, speed: 0, ignition: false, rpm: 0, fuel: baseFuel, state: 'offline',
      lastUpdate: now - (3 + (n % 5)) * 3600_000 - n * 61_000, parkedSince: last ? new Date(last.end).getTime() : null, extVoltage: heavy ? 23.9 : 11.6, gsm: 0, satellites: 0,
    };
  }
  // a blocked vehicle (immobilizer armed) cannot start: it stays parked with the ignition off
  const blocked = !!(v.immobilizer && v.immobilizerActive);
  // demo: a driver asked to stop (block pending) parks about 45 s after the request
  const stopping = !!(v.immobilizerPending && v.immobilizerChangedAt && now - new Date(v.immobilizerChangedAt).getTime() > 45_000);
  const path = MOVING_IDS.has(v.id) && !blocked && !stopping ? getPath(v.id) : null;
  const lowVolt = dev.status === 'warning';
  if (path) {
    const kmPerSec = path.baseSpeed / 3600;
    const s = path.phase * path.length * 2 + elapsed * kmPerSec;
    const { p, heading } = sample(path, s);
    const trail: LatLng[] = [];
    for (let k = 24; k >= 0; k--) trail.push(sample(path, s - k * 0.35).p);
    const wave = Math.sin(elapsed / 23 + n) * 9 + Math.sin(elapsed / 7 + n * 2) * 4;
    const speed = Math.max(6, Math.round(path.baseSpeed + wave));
    const traveled = elapsed * kmPerSec;
    const fuel = Math.max(v.tankCapacity * 0.08, baseFuel - (traveled * v.normative) / 100);
    return {
      ...common, lat: p[0], lng: p[1], heading, speed, ignition: true, rpm: Math.round((heavy ? 850 : 950) + speed * (heavy ? 10 : 14) + Math.sin(elapsed + n) * 60),
      fuel: Math.round(fuel * 10) / 10, state: 'moving', lastUpdate: now - ((n * 3) % 9) * 1000, parkedSince: null, extVoltage: lowVolt ? 11.2 : heavy ? 27.9 : 14.1,
      gsm: 3 + (n % 3), satellites: 10 + (n % 7), din: [true, false, false, heavy], dout: common.dout, trail, odometer: Math.round(v.odometer + traveled),
    };
  }
  const idle = IDLE_IDS.has(v.id) && !blocked;
  return {
    ...common, lat: basePos[0], lng: basePos[1], heading: 0, speed: 0, ignition: idle, rpm: idle ? 780 + (n % 5) * 10 : 0, fuel: baseFuel,
    state: idle ? 'idle' : 'parked', lastUpdate: now - ((n * 11) % 50) * 1000 - 5000, parkedSince: last ? new Date(last.end).getTime() : now - 3600_000 * (n % 9 + 1),
    extVoltage: lowVolt ? 11.1 : idle ? (heavy ? 27.6 : 13.9) : heavy ? 25.1 : 12.5, gsm: 2 + (n % 4), satellites: 7 + (n % 8), din: [idle, false, false, false],
  };
}
