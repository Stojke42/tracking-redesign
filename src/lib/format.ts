import { format, formatDistanceToNowStrict } from 'date-fns';
import { srLatn } from 'date-fns/locale';

const toDate = (d: string | number | Date) => (d instanceof Date ? d : new Date(d));

export const fmtDateTime = (d: string | number | Date | null | undefined) => (d ? format(toDate(d), 'dd.MM.yyyy HH:mm') : '—');
export const fmtDateTimeSec = (d: string | number | Date | null | undefined) => (d ? format(toDate(d), 'dd.MM.yyyy HH:mm:ss') : '—');
export const fmtDate = (d: string | number | Date | null | undefined) => (d ? format(toDate(d), 'dd.MM.yyyy') : '—');
export const fmtTime = (d: string | number | Date | null | undefined) => (d ? format(toDate(d), 'HH:mm') : '—');
export const fmtTimeSec = (d: string | number | Date | null | undefined) => (d ? format(toDate(d), 'HH:mm:ss') : '—');
export const fmtMonth = (d: Date) => format(d, 'LLLL yyyy', { locale: srLatn });
export const fmtWeekday = (d: Date) => format(d, 'EEEEEE', { locale: srLatn });

export const fmtRelative = (d: string | number | Date | null | undefined) => {
  if (!d) return '—';
  const diff = Date.now() - toDate(d).getTime();
  if (diff < 45_000 && diff > -45_000) return 'upravo sada';
  const s = formatDistanceToNowStrict(toDate(d), { locale: srLatn });
  return diff > 0 ? `pre ${s}` : `za ${s}`;
};

const nf = (digits: number) => new Intl.NumberFormat('sr-Latn-RS', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const nfCache = new Map<number, Intl.NumberFormat>();
export const fmtNum = (v: number | null | undefined, digits = 0) => {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (!nfCache.has(digits)) nfCache.set(digits, nf(digits));
  return nfCache.get(digits)!.format(v);
};
export const fmtKm = (v: number | null | undefined, digits = 1) => `${fmtNum(v, digits)} km`;
export const fmtL = (v: number | null | undefined, digits = 1) => `${fmtNum(v, digits)} L`;
export const fmtKmh = (v: number | null | undefined) => `${fmtNum(v, 0)} km/h`;
export const fmtSigned = (v: number, digits = 1) => `${v > 0 ? '+' : ''}${fmtNum(v, digits)}`;
export const fmtMoney = (v: number | null | undefined, currency = 'RSD') => `${fmtNum(v, 0)} ${currency}`;

export const fmtDuration = (min: number | null | undefined) => {
  if (min === null || min === undefined) return '—';
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
};

export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

export const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'dj')
    .replace(/[-\s]+/g, ' ')
    .trim();

export const matches = (q: string, ...fields: (string | null | undefined)[]) => {
  if (!q) return true;
  const n = normalize(q);
  return fields.some((f) => f && normalize(f).includes(n));
};
