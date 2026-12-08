import { inGroup } from '@/lib/scope';
import type { Database, DeviceStatus, GpsDevice, InventoryItem, MaintenanceTask, Vehicle, VehicleLive, VehicleType } from '@/types';
import { MIN_TREAD } from '@/lib/tires';

export type Tri = '' | 'yes' | 'no';
export type ExpiryState = '' | 'has' | 'none' | 'valid' | 'expiring' | 'expired';
export type LiveState = VehicleLive['state'];
export type Priority = MaintenanceTask['priority'];

/** Equipment categories that can be filtered by presence / expiry. */
export const EQUIPMENT = [
  { id: 'insurance', label: 'Osiguranje' },
  { id: 'first_aid', label: 'Prva pomoć' },
  { id: 'fire_equipment', label: 'PP aparat' },
  { id: 'toll_tags', label: 'TAG uređaj' },
  { id: 'fuel_cards', label: 'Gorivna kartica' },
  { id: 'branding', label: 'Brendiranje' },
] as const;
export type EquipmentId = (typeof EQUIPMENT)[number]['id'];

export interface VehicleFilter {
  groups: string[];
  types: VehicleType[];
  status: '' | 'active' | 'inactive';
  drivers: string[]; // employee ids, '__none' = no driver
  driverMode: 'any' | 'default' | 'current';
  odoMin: string;
  odoMax: string;
  normMin: string;
  normMax: string;
  yearMin: string;
  yearMax: string;
  gps: Tri;
  liveStates: LiveState[];
  deviceStatus: DeviceStatus[];
  deviceModels: string[];
  operators: string[]; // '__none' = no SIM operator
  phone: string;
  imei: string;
  rpm: Tri;
  fuelData: Tri;
  fuelMin: string; // % of tank
  fuelMax: string;
  immobilizer: Tri;
  immobilizerActive: Tri;
  maintenance: '' | 'any_open' | 'none_open' | 'overdue' | 'due_within' | 'needs';
  maintDays: number;
  maintPriority: Priority[];
  maintCategories: string[];
  tireSeason: '' | 'Letnji' | 'Zimski' | 'Celogodišnji' | 'none';
  tireLowTread: boolean;
  tireStoredSets: Tri;
  registration: '' | 'valid' | 'expiring' | 'expired';
  equipment: Partial<Record<EquipmentId, ExpiryState>>;
  /** Horizon in days for "expiring" states (insurance, equipment, registration). */
  expiryDays: number;
}

export const EMPTY_FILTER: VehicleFilter = {
  groups: [], types: [], status: '', drivers: [], driverMode: 'any', odoMin: '', odoMax: '', normMin: '', normMax: '', yearMin: '', yearMax: '',
  gps: '', liveStates: [], deviceStatus: [], deviceModels: [], operators: [], phone: '', imei: '', rpm: '', fuelData: '', fuelMin: '', fuelMax: '',
  immobilizer: '', immobilizerActive: '', maintenance: '', maintDays: 30, maintPriority: [], maintCategories: [],
  tireSeason: '', tireLowTread: false, tireStoredSets: '', registration: '', equipment: {}, expiryDays: 30,
};

/** Everything a filter needs to know about one vehicle, computed once per render. */
export interface VehicleFacts {
  device: GpsDevice | null;
  live: VehicleLive | undefined;
  currentDriverId: string | null;
  openTasks: MaintenanceTask[];
  mountedSeason: string | null;
  storedSets: number;
  lowTread: boolean;
  /** Latest validity per equipment category (null = item without a date, undefined = none). */
  equipment: Partial<Record<EquipmentId, string | null>>;
}

export function buildFacts(db: Database, vehicles: Vehicle[], positions: Record<string, VehicleLive>): Map<string, VehicleFacts> {
  const devById = new Map(db.gpsDevices.map((d) => [d.id, d]));
  const ident = new Map(db.driverIdentifications.map((i) => [i.vehicleId, i.activeDriverId]));
  const tasks = new Map<string, MaintenanceTask[]>();
  for (const t of db.maintenance) if (t.status !== 'completed') (tasks.get(t.vehicleId) ?? tasks.set(t.vehicleId, []).get(t.vehicleId)!).push(t);
  const inv = new Map<string, InventoryItem[]>();
  for (const i of db.inventory) if (i.vehicleId && i.status !== 'disposed' && i.status !== 'inactive' && i.status !== 'stock') (inv.get(i.vehicleId) ?? inv.set(i.vehicleId, []).get(i.vehicleId)!).push(i);
  const out = new Map<string, VehicleFacts>();
  for (const v of vehicles) {
    const items = inv.get(v.id) ?? [];
    const sets = items.filter((i) => i.category === 'tire_sets');
    const mounted = sets.find((s) => s.status === 'mounted') ?? null;
    const mountedTires = mounted ? items.filter((i) => i.category === 'tires' && i.setId === mounted.id) : [];
    const equipment: VehicleFacts['equipment'] = {};
    for (const e of EQUIPMENT) {
      const own = items.filter((i) => i.category === e.id);
      if (!own.length) continue;
      const dates = own.map((i) => i.validUntil).filter((d): d is string => !!d).sort();
      equipment[e.id] = dates.length ? dates[dates.length - 1] : null;
    }
    out.set(v.id, {
      device: v.gpsDeviceId ? devById.get(v.gpsDeviceId) ?? null : null,
      live: positions[v.id],
      currentDriverId: ident.get(v.id) ?? null,
      openTasks: tasks.get(v.id) ?? [],
      mountedSeason: mounted ? String(mounted.attributes.season ?? '') || null : null,
      storedSets: sets.filter((s) => s.status !== 'mounted').length,
      lowTread: mountedTires.some((t) => Number(t.attributes.treadDepth) < (MIN_TREAD[String(t.attributes.season)] ?? 3)),
      equipment,
    });
  }
  return out;
}

const DAY = 86400000;
const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));
const tri = (want: Tri, has: boolean) => !want || (want === 'yes') === has;
const any = <T,>(list: T[], v: T) => !list.length || list.includes(v);

function expiry(date: string | null | undefined, horizonDays: number): 'valid' | 'expiring' | 'expired' {
  if (!date) return 'valid';
  const left = new Date(date).getTime() - Date.now();
  return left < 0 ? 'expired' : left <= horizonDays * DAY ? 'expiring' : 'valid';
}

export function matchesFilter(v: Vehicle, f: VehicleFilter, x: VehicleFacts): boolean {
  if ((f.groups.length && !f.groups.some((g) => inGroup(v, g))) || !any(f.types, v.type)) return false;
  if (f.status && v.status !== f.status) return false;

  if (f.drivers.length) {
    const ids = f.driverMode === 'default' ? [v.defaultDriverId] : f.driverMode === 'current' ? [x.currentDriverId] : [v.defaultDriverId, x.currentDriverId];
    const ok = f.drivers.some((d) => (d === '__none' ? ids.every((i) => !i) : ids.includes(d)));
    if (!ok) return false;
  }

  const odo = x.live?.odometer ?? v.odometer;
  const [o1, o2, n1, n2, y1, y2] = [num(f.odoMin), num(f.odoMax), num(f.normMin), num(f.normMax), num(f.yearMin), num(f.yearMax)];
  if ((o1 !== null && odo < o1) || (o2 !== null && odo > o2)) return false;
  if ((n1 !== null && v.normative < n1) || (n2 !== null && v.normative > n2)) return false;
  if ((y1 !== null && v.year < y1) || (y2 !== null && v.year > y2)) return false;

  const d = x.device;
  if (!tri(f.gps, !!d)) return false;
  if (f.liveStates.length && !f.liveStates.includes(x.live?.state ?? 'nogps')) return false;
  if (f.deviceStatus.length && (!d || !f.deviceStatus.includes(d.status))) return false;
  if (f.deviceModels.length && (!d || !f.deviceModels.includes(d.model))) return false;
  if (f.operators.length && !f.operators.some((o) => (o === '__none' ? !d?.simOperator : d?.simOperator === o))) return false;
  if (f.phone.trim()) {
    const want = f.phone.replace(/\D/g, '');
    const have = (d?.simNumber ?? '').replace(/\D/g, '');
    if (!d || !(want ? have.includes(want) || have.includes(want.replace(/^0/, '381')) : d.simNumber.toLowerCase().includes(f.phone.toLowerCase()))) return false;
  }
  if (f.imei.trim() && !(d?.imei ?? '').includes(f.imei.replace(/\D/g, ''))) return false;
  if (!tri(f.rpm, !!d?.supports.includes('rpm'))) return false;
  if (!tri(f.fuelData, !!d?.supports.includes('fuel'))) return false;
  const [f1, f2] = [num(f.fuelMin), num(f.fuelMax)];
  if (f1 !== null || f2 !== null) {
    if (!d?.supports.includes('fuel') || !x.live || x.live.state === 'nogps') return false;
    const pct = (x.live.fuel / (v.tankCapacity || 1)) * 100;
    if ((f1 !== null && pct < f1) || (f2 !== null && pct > f2)) return false;
  }

  if (!tri(f.immobilizer, !!v.immobilizer)) return false;
  if (f.immobilizerActive && (!v.immobilizer || !tri(f.immobilizerActive, !!v.immobilizerActive))) return false;

  const tasks = x.openTasks.filter((t) => any(f.maintPriority, t.priority) && any(f.maintCategories, t.category));
  const now = Date.now();
  const odoNow = odo;
  const overdue = (t: MaintenanceTask) => new Date(t.dueDate).getTime() < now || (t.dueMileage !== null && odoNow >= t.dueMileage);
  const dueSoon = (t: MaintenanceTask) => !overdue(t) && (new Date(t.dueDate).getTime() <= now + f.maintDays * DAY || (t.dueMileage !== null && t.dueMileage - odoNow <= 1000));
  switch (f.maintenance) {
    case 'any_open': if (!tasks.length) return false; break;
    case 'none_open': if (x.openTasks.length) return false; break;
    case 'overdue': if (!tasks.some(overdue)) return false; break;
    case 'due_within': if (!tasks.some(dueSoon)) return false; break;
    case 'needs': if (!tasks.some((t) => overdue(t) || dueSoon(t))) return false; break;
    default: if ((f.maintPriority.length || f.maintCategories.length) && !tasks.length) return false;
  }

  if (f.tireSeason === 'none' ? !!x.mountedSeason : f.tireSeason && x.mountedSeason !== f.tireSeason) return false;
  if (f.tireLowTread && !x.lowTread) return false;
  if (!tri(f.tireStoredSets, x.storedSets > 0)) return false;

  if (f.registration && expiry(v.registrationExpiry, f.expiryDays) !== f.registration) return false;

  for (const [id, want] of Object.entries(f.equipment) as [EquipmentId, ExpiryState][]) {
    if (!want) continue;
    const has = id in x.equipment;
    if (want === 'has' && !has) return false;
    if (want === 'none' && has) return false;
    if (want === 'valid' || want === 'expiring' || want === 'expired') {
      if (!has || expiry(x.equipment[id], f.expiryDays) !== want) return false;
    }
  }
  return true;
}

/** Human-readable list of active filters (for chips), each with a function that clears it. */
export function activeFilters(f: VehicleFilter, names: { group: (id: string) => string; driver: (id: string) => string; typeLabel: (t: VehicleType) => string }): { key: string; label: string; clear: Partial<VehicleFilter> }[] {
  const out: { key: string; label: string; clear: Partial<VehicleFilter> }[] = [];
  const triL = (t: Tri, yes: string, no: string) => (t === 'yes' ? yes : no);
  const range = (a: string, b: string, unit: string) => (a && b ? `${a}–${b} ${unit}` : a ? `≥ ${a} ${unit}` : `≤ ${b} ${unit}`);
  const list = (xs: string[]) => (xs.length > 2 ? `${xs.slice(0, 2).join(', ')} +${xs.length - 2}` : xs.join(', '));
  if (f.groups.length) out.push({ key: 'groups', label: `Grupa: ${list(f.groups.map(names.group))}`, clear: { groups: [] } });
  if (f.types.length) out.push({ key: 'types', label: `Tip: ${list(f.types.map(names.typeLabel))}`, clear: { types: [] } });
  if (f.status) out.push({ key: 'status', label: f.status === 'active' ? 'Aktivna vozila' : 'Neaktivna vozila', clear: { status: '' } });
  if (f.drivers.length) out.push({ key: 'drivers', label: `Vozač${f.driverMode === 'current' ? ' (trenutni)' : f.driverMode === 'default' ? ' (podrazumevani)' : ''}: ${list(f.drivers.map((d) => (d === '__none' ? 'bez vozača' : names.driver(d))))}`, clear: { drivers: [] } });
  if (f.odoMin || f.odoMax) out.push({ key: 'odo', label: `Kilometraža ${range(f.odoMin, f.odoMax, 'km')}`, clear: { odoMin: '', odoMax: '' } });
  if (f.normMin || f.normMax) out.push({ key: 'norm', label: `Normativ ${range(f.normMin, f.normMax, 'L/100')}`, clear: { normMin: '', normMax: '' } });
  if (f.yearMin || f.yearMax) out.push({ key: 'year', label: `Godište ${range(f.yearMin, f.yearMax, '')}`.trim(), clear: { yearMin: '', yearMax: '' } });
  if (f.gps) out.push({ key: 'gps', label: triL(f.gps, 'Ima GPS uređaj', 'Bez GPS uređaja'), clear: { gps: '' } });
  if (f.liveStates.length) out.push({ key: 'live', label: `Stanje: ${f.liveStates.length} izabrano`, clear: { liveStates: [] } });
  if (f.deviceStatus.length) out.push({ key: 'devst', label: `Status uređaja: ${f.deviceStatus.length} izabrano`, clear: { deviceStatus: [] } });
  if (f.deviceModels.length) out.push({ key: 'models', label: `Model: ${list(f.deviceModels)}`, clear: { deviceModels: [] } });
  if (f.operators.length) out.push({ key: 'ops', label: `Operater: ${list(f.operators.map((o) => (o === '__none' ? 'bez SIM' : o)))}`, clear: { operators: [] } });
  if (f.phone) out.push({ key: 'phone', label: `SIM broj: ${f.phone}`, clear: { phone: '' } });
  if (f.imei) out.push({ key: 'imei', label: `IMEI: ${f.imei}`, clear: { imei: '' } });
  if (f.rpm) out.push({ key: 'rpm', label: triL(f.rpm, 'Ima RPM', 'Nema RPM'), clear: { rpm: '' } });
  if (f.fuelData) out.push({ key: 'fuelData', label: triL(f.fuelData, 'Ima podatke goriva', 'Nema podatke goriva'), clear: { fuelData: '' } });
  if (f.fuelMin || f.fuelMax) out.push({ key: 'fuel', label: `Nivo goriva ${range(f.fuelMin, f.fuelMax, '%')}`, clear: { fuelMin: '', fuelMax: '' } });
  if (f.immobilizer) out.push({ key: 'imob', label: triL(f.immobilizer, 'Ima imobilizator', 'Nema imobilizator'), clear: { immobilizer: '' } });
  if (f.immobilizerActive) out.push({ key: 'imobA', label: triL(f.immobilizerActive, 'Imobilizator aktiviran', 'Imobilizator nije aktiviran'), clear: { immobilizerActive: '' } });
  const maint = { any_open: 'Ima otvoreno održavanje', none_open: 'Bez otvorenog održavanja', overdue: 'Održavanje kasni', due_within: `Održavanje u narednih ${f.maintDays} dana`, needs: `Potrebno održavanje (kasni ili u ${f.maintDays} d)` } as const;
  if (f.maintenance) out.push({ key: 'maint', label: maint[f.maintenance], clear: { maintenance: '' } });
  if (f.maintPriority.length) out.push({ key: 'prio', label: `Prioritet: ${f.maintPriority.map((p) => ({ low: 'nizak', medium: 'srednji', high: 'visok' })[p]).join(', ')}`, clear: { maintPriority: [] } });
  if (f.maintCategories.length) out.push({ key: 'mcat', label: `Vrsta održavanja: ${f.maintCategories.length}`, clear: { maintCategories: [] } });
  if (f.tireSeason) out.push({ key: 'tire', label: f.tireSeason === 'none' ? 'Bez montiranog kompleta' : `Montiran ${f.tireSeason.toLowerCase()} komplet`, clear: { tireSeason: '' } });
  if (f.tireLowTread) out.push({ key: 'tread', label: 'Istrošene gume', clear: { tireLowTread: false } });
  if (f.tireStoredSets) out.push({ key: 'stored', label: triL(f.tireStoredSets, 'Ima komplet na lageru', 'Nema komplet na lageru'), clear: { tireStoredSets: '' } });
  const exp = { has: 'ima', none: 'nema', valid: 'važi', expiring: `ističe za ${f.expiryDays} d`, expired: 'isteklo' } as const;
  if (f.registration) out.push({ key: 'reg', label: `Registracija: ${exp[f.registration]}`, clear: { registration: '' } });
  for (const e of EQUIPMENT) {
    const s = f.equipment[e.id];
    if (s) out.push({ key: `eq-${e.id}`, label: `${e.label}: ${exp[s]}`, clear: { equipment: { ...f.equipment, [e.id]: '' } } });
  }
  return out;
}
