import type { ClassificationRule, GeoClass, Geofence, GeofenceType, Route, RouteType } from '@/types';
import { pointInPolygon } from './geo';

export const geoClassOf = (t: GeofenceType | undefined | null): GeoClass | null =>
  !t ? null : ['business', 'office', 'warehouse', 'customer'].includes(t) ? 'business' : t === 'private' ? 'private' : null;

export function findGeofenceAt(lat: number, lng: number, geofences: Geofence[]) {
  return geofences.find((g) => g.polygon.length >= 3 && pointInPolygon([lat, lng], g.polygon)) ?? null;
}

export function classify(
  sc: GeoClass | null,
  ec: GeoClass | null,
  rules: ClassificationRule[],
): RouteType {
  const from = sc ?? 'none';
  const to = ec ?? 'none';
  const custom = rules.filter((r) => !r.builtIn);
  const hit =
    custom.find((r) => r.from === from && r.to === to) ??
    custom.find((r) => (r.from === from || r.from === 'any') && (r.to === to || r.to === 'any')) ??
    rules.filter((r) => r.builtIn).find((r) => r.from === from && r.to === to);
  if (hit) return hit.result;
  if (sc && ec && sc === ec) return sc;
  return 'unclassified';
}

export interface EnrichedRoute extends Route {
  startGeofence: Geofence | null;
  endGeofence: Geofence | null;
  autoType: RouteType;
  overridden: boolean;
}

export function enrichRoutes(
  routes: Route[],
  geofences: Geofence[],
  rules: ClassificationRule[],
  overrides: Record<string, RouteType>,
): EnrichedRoute[] {
  const byCustomer = new Map<string, Geofence[]>();
  for (const g of geofences) (byCustomer.get(g.customerId) ?? byCustomer.set(g.customerId, []).get(g.customerId)!).push(g);
  const rulesBy = new Map<string, ClassificationRule[]>();
  for (const r of rules) (rulesBy.get(r.customerId) ?? rulesBy.set(r.customerId, []).get(r.customerId)!).push(r);
  return routes.map((r) => {
    const gfs = byCustomer.get(r.customerId) ?? [];
    const startGeofence = findGeofenceAt(r.startLat, r.startLng, gfs);
    const endGeofence = findGeofenceAt(r.endLat, r.endLng, gfs);
    const autoType = classify(geoClassOf(startGeofence?.type), geoClassOf(endGeofence?.type), rulesBy.get(r.customerId) ?? []);
    const ov = overrides[r.id];
    return { ...r, startGeofence, endGeofence, autoType, type: ov ?? autoType, overridden: !!ov };
  });
}
