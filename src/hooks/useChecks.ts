import { useEffect, useMemo } from 'react';
import { useDb } from '@/store/db';
import { useSession } from '@/store/session';
import { computeChecks, mergeRouteEvents, tagLabel, type Checks } from '@/lib/checks';
import type { Database, NotificationRecord } from '@/types';
import { isWithinWork } from '@/lib/workHours';

const regLookup = (db: Database) => {
  const m = new Map(db.vehicles.map((v) => [v.id, v.registration]));
  return (id: string | null) => (id ? m.get(id) ?? '—' : '—');
};

/** TAG / fuel receipt cross-checks for the current data (recomputed when inventory assignments change). */
export function useChecks(): Checks {
  const inventory = useDb((s) => s.db.inventory);
  const vehicles = useDb((s) => s.db.vehicles);
  return useMemo(() => computeChecks(inventory, regLookup({ vehicles } as Database)), [inventory, vehicles]);
}

export function currentChecks(): Checks {
  const db = useDb.getState().db;
  return computeChecks(db.inventory, regLookup(db));
}

/** All events of a route: telemetry events plus toll passes, TAG and fuel receipt mismatches. */
export const routeEvents = (routeId: string) => mergeRouteEvents(routeId, currentChecks());

/**
 * Raises an in-app notification once per detected problem: a toll trip read on a TAG whose vehicle wasn't there,
 * a fuel receipt that doesn't match the tank sensor, a card charged without a refuel.
 */
export function useCheckNotifications() {
  const checks = useChecks();
  const loggedIn = useSession((s) => !!s.userId);
  useEffect(() => {
    if (!loggedIn) return;
    const db = useDb.getState().db;
    const reg = regLookup(db);
    const have = new Set(db.notifications.map((n) => n.eventId).filter(Boolean));
    const out: Omit<NotificationRecord, 'id'>[] = [];
    const base = { type: 'alert' as const, ruleId: null, severity: 'high' as const, channel: 'app' as const, recipients: [], status: 'delivered' as const, read: false };
    const trips = new Map<string, typeof checks.toll>();
    for (const c of checks.toll) if (c.status === 'mismatch') trips.set(c.tripId, [...(trips.get(c.tripId) ?? []), c]);
    for (const [tripId, cs] of trips) {
      const key = `toll:${tripId}`;
      if (have.has(key) || !cs[0].vehicleId || !cs[0].customerId) continue;
      const entry = cs.find((c) => c.pass.kind === 'entry') ?? cs[0];
      const exit = cs.find((c) => c.pass.kind === 'exit');
      const likely = cs.find((c) => c.likelyVehicleId)?.likelyVehicleId ?? null;
      out.push({
        ...base, customerId: cs[0].customerId, timestamp: (exit ?? entry).pass.timestamp, category: 'toll_mismatch', vehicleId: cs[0].vehicleId, eventId: key, link: '/garage/toll_tags',
        title: `TAG očitan van rute – ${reg(cs[0].vehicleId)}`,
        message: `${tagLabel(entry.pass.tagNumber)} očitan na relaciji ${entry.pass.station}${exit ? ` → ${exit.pass.station}` : ''}, a vozilo ${reg(cs[0].vehicleId)} nije bilo tamo.${likely ? ` Verovatno je u vozilu ${reg(likely)}.` : ''}`,
      });
    }
    for (const c of checks.fuel) {
      if (c.status !== 'mismatch' && c.status !== 'no_refuel') continue;
      const key = `fuel:${c.tx.id}`;
      if (have.has(key)) continue;
      out.push({
        ...base, customerId: c.tx.customerId, timestamp: c.tx.timestamp, category: 'fuel_mismatch', vehicleId: c.tx.vehicleId, eventId: key, link: '/garage/fuel_cards',
        title: c.status === 'mismatch' ? `Račun za gorivo odstupa – ${reg(c.tx.vehicleId)}` : `Točenje bez vozila – ${reg(c.tx.vehicleId)}`,
        message: c.status === 'mismatch'
          ? `Po računu ${c.tx.receiptNo} natočeno ${c.tx.liters.toFixed(1).replace('.', ',')} L, senzor registrovao ${(c.sensorLiters ?? 0).toFixed(1).replace('.', ',')} L (razlika ${(c.diff ?? 0).toFixed(1).replace('.', ',')} L).`
          : `Kartica ${c.tx.cardNumber} zadužena za ${c.tx.liters.toFixed(1).replace('.', ',')} L (${c.tx.station}), a vozilo nije točilo gorivo.`,
      });
    }
    if (out.length) useDb.getState().addNotifications(out.sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
  }, [checks, loggedIn]);
}

/** Is an event outside its driver's working hours? (Zone entries/exits and other detections are marked.) */
export function useOutsideWork() {
  const employees = useDb((s) => s.db.employees);
  return useMemo(() => {
    const m = new Map(employees.map((e) => [e.id, e.workSchedule]));
    return (e: { driverId: string | null; timestamp: string }) => (e.driverId ? isWithinWork(m.get(e.driverId), e.timestamp) === false : false);
  }, [employees]);
}
