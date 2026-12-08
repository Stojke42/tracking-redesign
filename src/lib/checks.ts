/**
 * Cross-checks of external data against the GPS history:
 * - TAG reads at toll stations vs. the position of the vehicle the TAG is registered to
 *   (detects a TAG moved to another vehicle without a record);
 * - fuel card receipts vs. the fuel level sensor (detects receipts that don't match what went into the tank).
 * The result also provides the derived map events (toll passes, TAG mismatches, receipt mismatches).
 */
import { EVENTS_BY_ROUTE, FUEL_EVENTS, FUEL_TRANSACTIONS, ROUTES, ROUTE_POINTS, TOLL_PASSES } from './seed';
import { haversine } from './geo';
import { fmtNum, fmtTime } from './format';
import type { DrivingEvent, FuelEvent, FuelTransaction, InventoryItem, Route, TollPass } from '@/types';

export const TOLL_MATCH_KM = 3;
export const FUEL_MATCH_MIN = 60;
export const fuelTolerance = (liters: number) => Math.max(5, liters * 0.08);

export type CheckStatus = 'ok' | 'mismatch' | 'no_gps';

export interface TollCheck {
  pass: TollPass;
  /** Vehicle the TAG was registered to at the time of the read. */
  vehicleId: string | null;
  customerId: string | null;
  status: CheckStatus;
  /** Distance between the read and where the registered vehicle was. */
  distanceKm: number | null;
  vehiclePos: { lat: number; lng: number; moving: boolean } | null;
  /** Vehicle that actually was at the toll station at that moment (GPS), when it isn't the registered one. */
  likelyVehicleId: string | null;
  /** The entry/exit pair this read belongs to. */
  tripId: string;
}

export interface FuelCheck {
  tx: FuelTransaction;
  status: CheckStatus | 'no_refuel';
  fuelEvent: FuelEvent | null;
  sensorLiters: number | null;
  /** Receipt liters minus sensor liters. */
  diff: number | null;
}

export interface Checks {
  toll: TollCheck[];
  tollByPass: Map<string, TollCheck>;
  fuel: FuelCheck[];
  fuelByTx: Map<string, FuelCheck>;
  events: DrivingEvent[];
  eventsByRoute: Record<string, DrivingEvent[]>;
}

const t = (iso: string) => new Date(iso).getTime();
const GPS_FROM = Math.min(...ROUTES.map((r) => t(r.start)));
const ROUTES_BY_VEHICLE = ROUTES.reduce<Record<string, Route[]>>((a, r) => ((a[r.vehicleId] ??= []).push(r), a), {});
Object.values(ROUTES_BY_VEHICLE).forEach((rs) => rs.sort((a, b) => a.start.localeCompare(b.start)));

/** Index of the route point closest in time. */
function pointIndexAt(route: Route, ts: number) {
  const pts = ROUTE_POINTS[route.id] ?? [];
  const sec = (ts - t(route.start)) / 1000;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid][0] < sec) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo);
}

/** Where a vehicle was at a moment, from its GPS history: on a route (moving) or where its last route ended (parked). */
export function positionAt(vehicleId: string, ts: number): { lat: number; lng: number; moving: boolean; route: Route | null } | null {
  const rs = ROUTES_BY_VEHICLE[vehicleId] ?? [];
  let last: Route | null = null;
  for (const r of rs) {
    const s = t(r.start);
    const e = t(r.end);
    if (ts >= s && ts <= e) {
      const p = (ROUTE_POINTS[r.id] ?? [])[pointIndexAt(r, ts)];
      return p ? { lat: p[1], lng: p[2], moving: true, route: r } : null;
    }
    if (e < ts) last = r;
  }
  if (last) return { lat: last.endLat, lng: last.endLng, moving: false, route: null };
  return null;
}

/** Vehicle an inventory item (TAG, fuel card) was registered to at a moment, from its assignment history. */
export function assignedAt(item: InventoryItem | undefined, ts: number): string | null {
  if (!item) return null;
  let v: string | null | undefined;
  for (const h of [...item.history].sort((a, b) => a.date.localeCompare(b.date))) {
    if (t(h.date) > ts) break;
    if (h.action === 'assigned') v = h.vehicleId;
    if (h.action === 'unassigned') v = null;
  }
  return v === undefined ? item.vehicleId : v;
}

/** The nearest route of a vehicle to a moment (the one covering it, else the closest on the same day). */
function nearestRoute(vehicleId: string, ts: number): Route | null {
  const rs = ROUTES_BY_VEHICLE[vehicleId] ?? [];
  let best: Route | null = null;
  let bd = Infinity;
  for (const r of rs) {
    const d = ts < t(r.start) ? t(r.start) - ts : ts > t(r.end) ? ts - t(r.end) : 0;
    if (d < bd) { bd = d; best = r; }
  }
  return bd <= 18 * 3600e3 ? best : null;
}

/** Vehicles whose GPS puts them at a place at a moment. */
function whoWasThere(lat: number, lng: number, ts: number, exclude: string | null): string[] {
  const out: string[] = [];
  for (const r of ROUTES) {
    if (r.vehicleId === exclude || ts < t(r.start) || ts > t(r.end)) continue;
    const p = (ROUTE_POINTS[r.id] ?? [])[pointIndexAt(r, ts)];
    if (p && haversine([p[1], p[2]], [lat, lng]) <= TOLL_MATCH_KM) out.push(r.vehicleId);
  }
  return out;
}

export const tagLabel = (n: string) => (n.toUpperCase().startsWith('TAG') ? n : `TAG ${n}`);

const cache = new WeakMap<InventoryItem[], Checks>();

export function computeChecks(inventory: InventoryItem[], regOf: (id: string | null) => string = (id) => id ?? '—'): Checks {
  const hit = cache.get(inventory);
  if (hit) return hit;
  const byId = new Map(inventory.map((i) => [i.id, i]));
  const events: DrivingEvent[] = [];
  const push = (route: Route, e: Omit<DrivingEvent, 'routeId' | 'pointIndex' | 'driverId' | 'customerId' | 'vehicleId'>, ts: number) =>
    events.push({ ...e, routeId: route.id, vehicleId: route.vehicleId, driverId: route.driverId, customerId: route.customerId, pointIndex: pointIndexAt(route, ts) });

  // ---------------- TAG reads
  const toll: TollCheck[] = [];
  const openEntry = new Map<string, string>();
  for (const pass of TOLL_PASSES) {
    const ts = t(pass.timestamp);
    const tag = byId.get(pass.tagId);
    const vehicleId = assignedAt(tag, ts);
    let tripId = pass.id;
    if (pass.kind === 'entry') openEntry.set(pass.tagId, pass.id);
    else { tripId = openEntry.get(pass.tagId) ?? pass.id; openEntry.delete(pass.tagId); }
    const base = { pass, vehicleId, customerId: tag?.customerId ?? null, tripId, likelyVehicleId: null as string | null };
    if (ts < GPS_FROM || !vehicleId) { toll.push({ ...base, status: 'no_gps', distanceKm: null, vehiclePos: null }); continue; }
    const pos = positionAt(vehicleId, ts);
    if (!pos) { toll.push({ ...base, status: 'no_gps', distanceKm: null, vehiclePos: null }); continue; }
    const d = haversine([pos.lat, pos.lng], [pass.lat, pass.lng]);
    toll.push({ ...base, status: d <= TOLL_MATCH_KM ? 'ok' : 'mismatch', distanceKm: d, vehiclePos: { lat: pos.lat, lng: pos.lng, moving: pos.moving } });
  }
  // A trip (entry + exit) is suspicious as a whole when either read doesn't fit the registered vehicle.
  // The vehicle that carried the TAG is the one GPS puts at every read of the trip (entry and exit).
  const badTrips = new Set(toll.filter((c) => c.status === 'mismatch').map((c) => c.tripId));
  const tripReads = new Map<string, TollCheck[]>();
  for (const c of toll) if (c.status !== 'no_gps' && badTrips.has(c.tripId)) tripReads.set(c.tripId, [...(tripReads.get(c.tripId) ?? []), c]);
  for (const reads of tripReads.values()) {
    const seen = reads.map((c) => whoWasThere(c.pass.lat, c.pass.lng, t(c.pass.timestamp), c.vehicleId));
    const score = new Map<string, number>();
    seen.flat().forEach((v) => score.set(v, (score.get(v) ?? 0) + 1));
    const best = [...score.entries()].sort((a, b) => b[1] - a[1])[0];
    const likely = best && best[1] === reads.length ? best[0] : null;
    for (const c of reads) { c.status = 'mismatch'; c.likelyVehicleId = likely; }
  }
  for (const c of toll) {
    if (c.status === 'no_gps' || !c.vehicleId) continue;
    const p = c.pass;
    const ts = t(p.timestamp);
    const what = `${p.kind === 'entry' ? 'ulaz' : 'izlaz'} – ${p.station}${p.kind === 'exit' && p.entryStation ? ` (od ${p.entryStation}, ${fmtNum(p.distanceKm ?? 0, 0)} km)` : ''}`;
    if (c.status === 'ok') {
      const r = positionAt(c.vehicleId, ts)?.route;
      if (r) push(r, { id: `tl-${p.id}`, refId: p.id, type: 'toll_pass', timestamp: p.timestamp, lat: p.lat, lng: p.lng, severity: 'low', value: p.amount, threshold: 0, unit: p.amount ? p.currency : '', description: `Naplatna stanica: ${what}. ${tagLabel(p.tagNumber)}.` }, ts);
      continue;
    }
    const r = nearestRoute(c.vehicleId, ts);
    const where = c.vehiclePos ? `${c.vehiclePos.moving ? 'u vožnji' : 'parkirano'} ${fmtNum(c.distanceKm ?? 0, 1)} km dalje` : 'na drugoj lokaciji';
    const likely = c.likelyVehicleId ? ` Prema GPS-u, kroz stanicu je u tom trenutku prošlo vozilo ${regOf(c.likelyVehicleId)} – TAG je verovatno premešten u njega.` : '';
    if (r) push(r, { id: `tm-${p.id}`, refId: p.id, type: 'toll_mismatch', timestamp: p.timestamp, lat: p.lat, lng: p.lng, severity: 'high', value: c.distanceKm ?? 0, threshold: TOLL_MATCH_KM, unit: 'km', description: `${tagLabel(p.tagNumber)} vozila ${regOf(c.vehicleId)} očitan u ${fmtTime(p.timestamp)} (${what}), a vozilo je tada bilo ${where}. Premeštanje TAG-a nije evidentirano.${likely}` }, ts);
    if (c.likelyVehicleId) {
      const rb = positionAt(c.likelyVehicleId, ts)?.route;
      if (rb) push(rb, { id: `tb-${p.id}`, refId: p.id, type: 'toll_pass', timestamp: p.timestamp, lat: p.lat, lng: p.lng, severity: 'medium', value: p.amount, threshold: 0, unit: p.amount ? p.currency : '', description: `Naplatna stanica: ${what}. Očitan ${tagLabel(p.tagNumber)} koji je u sistemu zadužen na vozilu ${regOf(c.vehicleId)}.` }, ts);
    }
  }

  // ---------------- Fuel receipts
  const refuels = FUEL_EVENTS.filter((f) => f.difference > 0);
  const fuel: FuelCheck[] = FUEL_TRANSACTIONS.map((tx) => {
    const ts = t(tx.timestamp);
    const card = byId.get(tx.cardId);
    const vehicleId = assignedAt(card, ts) ?? tx.vehicleId;
    if (ts < GPS_FROM) return { tx, status: 'no_gps', fuelEvent: null, sensorLiters: null, diff: null };
    let best: FuelEvent | null = null;
    for (const f of refuels) if (f.vehicleId === vehicleId && Math.abs(t(f.timestamp) - ts) <= FUEL_MATCH_MIN * 60e3 && (!best || Math.abs(t(f.timestamp) - ts) < Math.abs(t(best.timestamp) - ts))) best = f;
    if (!best) return { tx, status: 'no_refuel', fuelEvent: null, sensorLiters: null, diff: null };
    const diff = Math.round((tx.liters - best.difference) * 10) / 10;
    return { tx, status: Math.abs(diff) > fuelTolerance(tx.liters) ? 'mismatch' : 'ok', fuelEvent: best, sensorLiters: best.difference, diff };
  });
  for (const c of fuel) {
    const { tx } = c;
    const ts = t(tx.timestamp);
    if (c.status === 'mismatch' && c.fuelEvent) {
      const r = (c.fuelEvent.routeId && ROUTES.find((x) => x.id === c.fuelEvent!.routeId)) || nearestRoute(c.fuelEvent.vehicleId, ts);
      if (r) push(r, { id: `fm-${tx.id}`, refId: tx.id, type: 'fuel_mismatch', timestamp: tx.timestamp, lat: c.fuelEvent.lat, lng: c.fuelEvent.lng, severity: 'high', value: c.diff ?? 0, threshold: Math.round(fuelTolerance(tx.liters)), unit: 'L', description: `Račun ${tx.receiptNo} (${tx.station}): ${fmtNum(tx.liters, 1)} L, a senzor nivoa goriva je registrovao ${fmtNum(c.sensorLiters ?? 0, 1)} L. Razlika ${fmtNum(c.diff ?? 0, 1)} L nije završila u rezervoaru.` }, ts);
    }
    if (c.status === 'no_refuel') {
      const r = nearestRoute(tx.vehicleId, ts);
      const pos = positionAt(tx.vehicleId, ts);
      const lat = tx.lat ?? pos?.lat;
      const lng = tx.lng ?? pos?.lng;
      if (r && lat != null && lng != null) push(r, { id: `fn-${tx.id}`, refId: tx.id, type: 'fuel_mismatch', timestamp: tx.timestamp, lat, lng, severity: 'high', value: tx.liters, threshold: 0, unit: 'L', description: `Kartica ${tx.cardNumber} zadužena za ${fmtNum(tx.liters, 1)} L (${tx.station}, račun ${tx.receiptNo}), a senzor ne pokazuje točenje – vozilo je tada bilo ${pos ? (pos.moving ? 'u vožnji' : `parkirano ${fmtNum(haversine([pos.lat, pos.lng], [lat, lng]), 1)} km od pumpe`) : 'van dometa'}.` }, ts);
    }
  }

  const eventsByRoute: Record<string, DrivingEvent[]> = {};
  for (const e of events) (eventsByRoute[e.routeId] ??= []).push(e);
  const res: Checks = { toll, tollByPass: new Map(toll.map((c) => [c.pass.id, c])), fuel, fuelByTx: new Map(fuel.map((c) => [c.tx.id, c])), events, eventsByRoute };
  cache.set(inventory, res);
  return res;
}

/** Static driving events of a route plus the derived ones, in time order. */
export function mergeRouteEvents(routeId: string, checks: Checks): DrivingEvent[] {
  const base = EVENTS_BY_ROUTE[routeId] ?? [];
  const extra = checks.eventsByRoute[routeId];
  return extra ? [...base, ...extra].sort((a, b) => a.timestamp.localeCompare(b.timestamp)) : base;
}
