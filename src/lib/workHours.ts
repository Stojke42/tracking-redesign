import type { Employee, WorkSchedule } from '@/types';

export const DAY_SHORT = ['Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub', 'Ned'];
export const DEFAULT_SCHEDULE: WorkSchedule = { days: [1, 2, 3, 4, 5], from: '08:00', to: '16:00' };

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
/** ISO weekday: 1 = Monday … 7 = Sunday */
const isoDay = (d: Date) => ((d.getDay() + 6) % 7) + 1;

/** Is the moment inside the schedule? Night shifts (to < from) continue past midnight. */
export function isWithinWork(s: WorkSchedule | null | undefined, at: Date | string | number): boolean | null {
  if (!s || !s.days.length) return null;
  const d = new Date(at);
  const min = d.getHours() * 60 + d.getMinutes();
  const from = toMin(s.from);
  const to = toMin(s.to);
  if (from <= to) return s.days.includes(isoDay(d)) && min >= from && min < to;
  if (min >= from) return s.days.includes(isoDay(d));
  const prev = new Date(d.getTime() - 86400000);
  return min < to && s.days.includes(isoDay(prev));
}

/** "Pon–Pet 07:00–15:00", "Pon, Sre, Pet 06:00–14:00" */
export function fmtDays(days: number[]) {
  const ds = [...days].sort((a, b) => a - b);
  if (!ds.length) return '—';
  const contiguous = ds.every((d, i) => i === 0 || d === ds[i - 1] + 1);
  if (contiguous && ds.length > 2) return `${DAY_SHORT[ds[0] - 1]}–${DAY_SHORT[ds[ds.length - 1] - 1]}`;
  return ds.map((d) => DAY_SHORT[d - 1]).join(', ');
}
export const fmtSchedule = (s: WorkSchedule | null | undefined) => (s && s.days.length ? `${fmtDays(s.days)} ${s.from}–${s.to}` : 'Nije definisano');

export const scheduleOf = (e: Employee | null | undefined) => e?.workSchedule ?? null;
