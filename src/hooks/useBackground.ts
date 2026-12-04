import { useEffect } from 'react';
import { addDays, addMonths, setDate, setHours, setMinutes } from 'date-fns';
import { useDb, currentUser } from '@/store/db';
import { useLive } from '@/store/live';
import { useSession } from '@/store/session';
import { computeLive, MOVING_IDS } from '@/lib/sim';
import { computeScope } from '@/lib/scope';
import { toast } from '@/store/toast';
import type { ReportTemplate } from '@/types';

/** Applies the light / dark theme class. */
export function useThemeClass() {
  const theme = useSession((s) => s.theme);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
}

/** Simulated live GPS feed + simulated alert generation. */
export function useLiveSimulation() {
  useEffect(() => {
    let tick = 0;
    const run = (force = false) => {
      const { db } = useDb.getState();
      if (!force && !db.settings.liveSimulation) return;
      useLive.getState().setPositions(computeLive(db, Date.now(), db.settings.simulationSpeed));
      tick++;
      if (db.settings.alertSimulation && db.settings.liveSimulation && tick % 22 === 0) simulateAlert();
    };
    run(true);
    const t = setInterval(run, 2000);
    return () => clearInterval(t);
  }, []);
}

function simulateAlert() {
  const { db, addNotifications } = useDb.getState();
  const positions = useLive.getState().positions;
  const rules = db.alerts.filter((a) => a.enabled && (a.category === 'speeding' || a.category === 'rpm'));
  if (!rules.length) return;
  const rule = rules[Math.floor(Math.random() * rules.length)];
  const candidates = db.vehicles.filter(
    (v) => v.customerId === rule.customerId && MOVING_IDS.has(v.id) && (rule.vehicleIds.includes(v.id) || rule.groupIds.includes(v.groupId) || (!rule.vehicleIds.length && !rule.groupIds.length)),
  );
  if (!candidates.length) return;
  const v = candidates[Math.floor(Math.random() * candidates.length)];
  const live = positions[v.id];
  let message: string;
  if (rule.category === 'speeding') {
    const limit = rule.thresholdMode === 'percent' ? 80 : rule.threshold ?? 130;
    const actual = rule.thresholdMode === 'percent' ? Math.round(limit * (1 + (rule.threshold ?? 20) / 100) + 3 + Math.random() * 10) : limit + 4 + Math.round(Math.random() * 18);
    message = `Prekoračenje brzine za ${actual - limit} km/h. Stvarna brzina: ${actual} km/h. Ograničenje: ${limit} km/h.`;
  } else {
    const rpm = (rule.max ?? 2200) + 150 + Math.round(Math.random() * 600);
    message = `Prekoračen dozvoljeni broj obrtaja: ${rpm.toLocaleString('de-DE')} RPM duže od ${rule.duration} s.`;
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
      message: `${message}${live ? ` Lokacija: ${live.lat.toFixed(5)}, ${live.lng.toFixed(5)}.` : ''}`,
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

export function nextRunOf(t: ReportTemplate, from: Date) {
  const [h, m] = t.scheduleTime.split(':').map(Number);
  const at = (d: Date) => setMinutes(setHours(d, h || 0), m || 0);
  let d = at(from);
  if (t.schedule === 'daily' || t.schedule === 'custom') {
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
        if (next <= now) {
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
