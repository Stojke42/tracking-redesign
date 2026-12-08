import { addDays, differenceInCalendarDays, startOfDay } from 'date-fns';
import meta from '@/data/meta.json';
import customers from '@/data/customers.json';
import users from '@/data/users.json';
import employees from '@/data/employees.json';
import groups from '@/data/groups.json';
import vehicles from '@/data/vehicles.json';
import gpsDevices from '@/data/gps-devices.json';
import driverIdentifications from '@/data/driver-identifications.json';
import routesRaw from '@/data/routes.json';
import routePointsRaw from '@/data/route-points.json';
import eventsRaw from '@/data/driving-events.json';
import fuelRaw from '@/data/fuel-events.json';
import tollRaw from '@/data/toll-passes.json';
import fuelTxRaw from '@/data/fuel-transactions.json';
import geofences from '@/data/geofences.json';
import inventory from '@/data/inventory.json';
import serviceProviders from '@/data/service-providers.json';
import tireChanges from '@/data/tire-changes.json';
import maintenance from '@/data/maintenance.json';
import alerts from '@/data/alerts.json';
import notifications from '@/data/notifications.json';
import reportTemplates from '@/data/report-templates.json';
import classificationRules from '@/data/classification-rules.json';
import activityLog from '@/data/activity-log.json';
import gazetteer from '@/data/gazetteer.json';
import type {
  Database,
  DemoUser,
  DrivingEvent,
  FuelEvent,
  FuelTransaction,
  TollPass,
  GazetteerEntry,
  Route,
  RoutePoint,
} from '@/types';

/** Seed data is generated around a fixed base date. Everything is shifted so the newest day is always "today". */
export const SEED_BASE = new Date(`${meta.baseDate}T00:00:00`);
export const dayShift = () => differenceInCalendarDays(startOfDay(new Date()), SEED_BASE);

export const shiftIso = (s: string | null | undefined, days: number) => (s ? addDays(new Date(s), days).toISOString() : (s ?? null));

const SHIFT = dayShift();

export const DEMO_USERS = users as DemoUser[];

export const ROUTES: Route[] = (routesRaw as Route[]).map((r) => ({ ...r, start: shiftIso(r.start, SHIFT)!, end: shiftIso(r.end, SHIFT)! }));
export const ROUTES_BY_ID = new Map(ROUTES.map((r) => [r.id, r]));
export const ROUTE_POINTS = routePointsRaw as unknown as Record<string, RoutePoint[]>;
export const EVENTS: DrivingEvent[] = (eventsRaw as DrivingEvent[]).map((e) => ({ ...e, timestamp: shiftIso(e.timestamp, SHIFT)! }));
export const EVENTS_BY_ROUTE = EVENTS.reduce<Record<string, DrivingEvent[]>>((acc, e) => {
  (acc[e.routeId] ??= []).push(e);
  return acc;
}, {});
export const FUEL_EVENTS: FuelEvent[] = (fuelRaw as FuelEvent[]).map((e) => ({ ...e, timestamp: shiftIso(e.timestamp, SHIFT)! }));
export const GAZETTEER = gazetteer as GazetteerEntry[];
export const TOLL_PASSES: TollPass[] = (tollRaw as TollPass[]).map((p) => ({ ...p, timestamp: shiftIso(p.timestamp, SHIFT)! }));
export const FUEL_TRANSACTIONS: FuelTransaction[] = (fuelTxRaw as FuelTransaction[]).map((t) => ({ ...t, timestamp: shiftIso(t.timestamp, SHIFT)! }));

export const DEFAULT_SETTINGS: Database['settings'] = {
  platformName: 'ST Fleet Solutions',
  defaultMapLayer: 'light',
  liveSimulation: true,
  simulationSpeed: 1,
  alertSimulation: true,
  defaultSpeedLimit: 130,
  idleThresholdMin: 5,
  sessionTimeoutMin: 60,
};

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

/** Builds a fresh mutable database from seed JSON, with dates shifted to today. */
export function createSeedDb(): Database {
  const s = SHIFT;
  const db: Database = clone({
    customers,
    employees,
    groups,
    vehicles,
    gpsDevices,
    driverIdentifications,
    geofences,
    inventory,
    serviceProviders,
    tireChanges,
    maintenance,
    alerts,
    notifications,
    reportTemplates,
    classificationRules,
    activityLog,
    routeTypeOverrides: {},
    accounts: {},
    settings: DEFAULT_SETTINGS,
  }) as unknown as Database;
  return shiftDb(db, s);
}

/** Ids of records that come from the seed JSON, per collection. Only these are moved along with "today". */
const idsOf = (arr: unknown) => new Set((arr as { id: string }[]).map((x) => x.id));
export const SEED_IDS: Record<string, Set<string>> = {
  vehicles: idsOf(vehicles),
  gpsDevices: idsOf(gpsDevices),
  driverIdentifications: new Set((driverIdentifications as { vehicleId: string }[]).map((x) => x.vehicleId)),
  inventory: idsOf(inventory),
  serviceProviders: idsOf(serviceProviders),
  tireChanges: idsOf(tireChanges),
  maintenance: idsOf(maintenance),
  notifications: idsOf(notifications),
  reportTemplates: idsOf(reportTemplates),
  activityLog: idsOf(activityLog),
};

/** A record key as used by the "touched" list: collection plus id (vehicle id for driver identifications). */
export const recordKey = (collection: string, id: string) => `${collection}:${id}`;

/**
 * Shifts the date fields of mutable collections by N days.
 * With `touched`, only untouched seed records are shifted: dates the user entered, and records the app created
 * at a real moment (alerts, log entries, new items), keep their value when the demo moves to a new day.
 */
export function shiftDb(db: Database, days: number, touched?: ReadonlySet<string>): Database {
  if (!days) return db;
  const sh = (v: string | null) => shiftIso(v, days);
  const may = (collection: string, id: string) => !touched || (SEED_IDS[collection]?.has(id) && !touched.has(recordKey(collection, id)));
  db.vehicles.forEach((v) => may('vehicles', v.id) && (v.registrationExpiry = sh(v.registrationExpiry) ?? v.registrationExpiry));
  db.gpsDevices.forEach((d) => may('gpsDevices', d.id) && (d.installedAt = sh(d.installedAt)));
  db.driverIdentifications.forEach((d) => may('driverIdentifications', d.vehicleId) && (d.identifiedAt = sh(d.identifiedAt)!));
  db.inventory.forEach((i) => {
    if (!may('inventory', i.id)) return;
    i.validUntil = sh(i.validUntil);
    i.createdAt = sh(i.createdAt)!;
    i.history.forEach((h) => (h.date = sh(h.date)!));
    for (const k of ['date', 'validFrom', 'reportedAt', 'lastInspection', 'appliedAt', 'issuedAt', 'purchasedAt', 'repairedAt']) {
      const v = i.attributes[k];
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) i.attributes[k] = sh(v);
    }
  });
  (db.serviceProviders ?? []).forEach((p) => may('serviceProviders', p.id) && (p.createdAt = sh(p.createdAt)!));
  (db.tireChanges ?? []).forEach((c) => {
    if (!may('tireChanges', c.id)) return;
    c.scheduledAt = sh(c.scheduledAt);
    c.notifiedAt = sh(c.notifiedAt);
    c.completedAt = sh(c.completedAt);
    c.createdAt = sh(c.createdAt)!;
  });
  db.maintenance.forEach((m) => {
    if (!may('maintenance', m.id)) return;
    m.dueDate = sh(m.dueDate)!;
    m.completedAt = sh(m.completedAt);
    m.createdAt = sh(m.createdAt)!;
  });
  db.notifications.forEach((n) => may('notifications', n.id) && (n.timestamp = sh(n.timestamp)!));
  db.reportTemplates.forEach((r) => may('reportTemplates', r.id) && (r.lastRun = sh(r.lastRun)));
  db.activityLog.forEach((a) => may('activityLog', a.id) && (a.timestamp = sh(a.timestamp)!));
  return db;
}
