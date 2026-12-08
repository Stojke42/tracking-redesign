import { inGroup } from '@/lib/scope';
import { useEffect } from 'react';
import { addDays, addMonths, setDate, setHours, setMinutes } from 'date-fns';
import { useDb, currentUser } from '@/store/db';
import { useLive } from '@/store/live';
import { useSession } from '@/store/session';
import { computeLive, MOVING_IDS } from '@/lib/sim';
import { computeScope } from '@/lib/scope';
import { toast } from '@/store/toast';
import type { ReportTemplate } from '@/types';
import { DEFAULT_CRON, nextCronRun } from '@/lib/cron';

/** Applies the light / dark theme class. */
export function useThemeClass() {
  const theme = useSession((s) => s.theme);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('dark-mode', theme === 'dark');
  }, [theme]);
}

/** Simulated live GPS feed + simulated alert generation. */
export function useLiveSimulation() {
  useEffect(() => {
    let tick = 0;
    const run = (force = false) => {
      const { db } = useDb.getState();
      if (!force && !db.settings.liveSimulation) return;
      const positions = computeLive(db, Date.now(), db.settings.simulationSpeed);
      useLive.getState().setPositions(positions);
      // a queued immobilizer block runs once the vehicle stands still and its device reports
      for (const v of db.vehicles) {
        const p = positions[v.id];
        if (v.immobilizerPending && p && (p.state === 'parked' || p.state === 'idle') && p.speed === 0) useDb.getState().applyPendingBlock(v.id);
      }
      tick++;
      if (db.settings.alertSimulation && db.settings.liveSimulation && tick % 22 === 0) simulateAlert();
    };
    run(true);
    const t = setInterval(run, 2000);
    return () => clearInterval(t);
  }, []);
}

/** Open-road speed limit outside settlements (km/h), the reference for percent-based speeding rules. */
const OPEN_ROAD_LIMIT = 80;

function simulateAlert() {
  const { db, addNotifications } = useDb.getState();
  const positions = useLive.getState().positions;
  const rules = db.alerts.filter((a) => a.enabled && (a.category === 'speeding' || a.category === 'rpm'));
  if (!rules.length) return;
  const rule = rules[Math.floor(Math.random() * rules.length)];
  const inRule = db.vehicles.filter(
    (v) => MOVING_IDS.has(v.id) && (rule.groupIds.some((g) => inGroup(v, g)) || (v.customerId === rule.customerId && (rule.vehicleIds.includes(v.id) || (!rule.vehicleIds.length && !rule.groupIds.length)))),
  );
  // The alarm is raised only for a vehicle whose live reading really breaks the rule, so the message matches the map.
  // Without road data, percent mode measures against the open-road limit outside settlements.
  const limit = rule.category === 'speeding' ? (rule.thresholdMode === 'percent' ? OPEN_ROAD_LIMIT : rule.threshold ?? db.settings.defaultSpeedLimit) : 0;
  const allowed = rule.thresholdMode === 'percent' ? limit * (1 + (rule.threshold ?? 20) / 100) : limit;
  const breaking = inRule.filter((v) => {
    const p = positions[v.id];
    if (!p?.ignition) return false;
    return rule.category === 'speeding' ? p.speed > allowed : p.rpm > (rule.max ?? 2200) || (p.rpm > 0 && p.rpm < (rule.min ?? 0));
  });
  if (!breaking.length) return;
  const v = breaking[Math.floor(Math.random() * breaking.length)];
  const live = positions[v.id];
  let message: string;
  if (rule.category === 'speeding') {
    message = `Prekoračenje brzine za ${live.speed - limit} km/h. Stvarna brzina: ${live.speed} km/h. Ograničenje: ${limit} km/h.`;
  } else {
    message = `Obrtaji motora van dozvoljenog opsega: ${live.rpm.toLocaleString('de-DE')} RPM duže od ${rule.duration} s.`;
  }
  const now = new Date().toISOString();
  addNotifications(
    rule.channels.map((channel) => ({
      customerId: rule.customerId,
      timestamp: now,
      type: 'alert' as const,
      category: rule.category,
      ruleId: rule.id,
      vehicleId: v.id,
      severity: rule.severity,
      title: `${rule.name} – ${v.registration}`,
      message: `${message} Lokacija: ${live.lat.toFixed(5)}, ${live.lng.toFixed(5)}.`,
      channel,
      recipients: rule.recipients.filter((r) => (channel === 'sms' ? r.startsWith('+') : r.includes('@'))),
      status: 'delivered' as const,
      read: false,
    })),
  );
  const user = currentUser();
  const scope = computeScope(useDb.getState().db, user, useSession.getState().activeCustomerId);
  if (scope.can('alerts.view') && scope.vehicleIds.has(v.id)) toast.warning(`Alarm: ${rule.name}`, `${v.registration} – ${message} (${rule.channels.map((c) => c.toUpperCase()).join(' + ')})`);
}

/** Next delivery after `from`; null when a custom cron expression is invalid or never matches. */
export function nextRunOf(t: ReportTemplate, from: Date): Date | null {
  if (t.schedule === 'custom') return nextCronRun(t.customCron || DEFAULT_CRON, from);
  const [h, m] = t.scheduleTime.split(':').map(Number);
  const at = (d: Date) => setMinutes(setHours(d, h || 0), m || 0);
  let d = at(from);
  if (t.schedule === 'daily') {
    if (d <= from) d = addDays(d, 1);
  } else if (t.schedule === 'weekly') {
    const diff = (t.weekday - d.getDay() + 7) % 7;
    d = addDays(d, diff);
    if (d <= from) d = addDays(d, 7);
  } else {
    d = at(setDate(from, t.monthDay || 1));
    if (d <= from) d = at(setDate(addMonths(from, 1), t.monthDay || 1));
  }
  return d;
}

/** Simulated delivery of scheduled reports – checked on startup and every minute. */
export function useReportScheduler() {
  useEffect(() => {
    const check = () => {
      const { db, upsert, addNotifications } = useDb.getState();
      const now = new Date();
      for (const t of db.reportTemplates) {
        if (!t.enabled) continue;
        const next = nextRunOf(t, new Date(t.lastRun ?? t.createdAt));
        if (next && next <= now) {
          addNotifications([
            {
              customerId: t.customerId,
              timestamp: now.toISOString(),
              type: 'report',
              category: 'report',
              ruleId: t.id,
              vehicleId: null,
              severity: 'low',
              title: `Automatski izveštaj poslat: ${t.name}`,
              message: `Izveštaj (${t.format.toUpperCase()}) isporučen na ${t.recipients.length} adres${t.recipients.length === 1 ? 'u' : 'e'}: ${t.recipients.join(', ')}.`,
              channel: 'email',
              recipients: t.recipients,
              status: 'delivered',
              read: false,
            },
          ]);
          upsert('reportTemplates', { ...t, lastRun: now.toISOString() }, null);
        }
      }
    };
    check();
    const i = setInterval(check, 60_000);
    return () => clearInterval(i);
  }, []);
}

/**
 * Demo data is dated relative to the day the page was loaded. When the calendar day changes while the app is open,
 * the page reloads (stored data is kept) so "today" is today again. It waits while a dialog is open, so nothing typed is lost.
 */
export function useDayRollover() {
  useEffect(() => {
    const loadedOn = new Date().toDateString();
    const check = () => {
      if (new Date().toDateString() === loadedOn) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      window.location.reload();
    };
    const i = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(i);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
}
