import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, Cpu, Gauge, KeyRound, ShieldCheck, SlidersHorizontal, User, Wrench, X, CircleDot, Car } from 'lucide-react';
import { Button, Drawer, Input, MultiSelect, Segmented, Select, Switch, cn, type Option } from '@/components/ui';
import { VEHICLE_STATE_META, VEHICLE_TYPE_LABELS, DEVICE_STATUS, MAINTENANCE_CATEGORY_LABELS } from '@/lib/labels';
import { EMPTY_FILTER, EQUIPMENT, type EquipmentId, type ExpiryState, type Tri, type VehicleFilter } from '@/lib/vehicleFilter';
import type { DeviceStatus, Employee, GpsDevice, Group, VehicleType } from '@/types';

const STORAGE_KEY = 'stfleet-vehicle-filter';

/** Filter state that survives navigation and reloads. */
export function usePersistentFilter() {
  const [f, setF] = useState<VehicleFilter>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? { ...EMPTY_FILTER, ...JSON.parse(raw) } : EMPTY_FILTER;
    } catch {
      return EMPTY_FILTER;
    }
  });
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(f));
  }, [f]);
  return [f, setF] as const;
}

function Section({ icon: Icon, title, count, children, defaultOpen = false }: { icon: typeof Car; title: string; count: number; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen || count > 0);
  return (
    <section className="border-b border-secondary last:border-b-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2.5 px-6 py-3.5 text-left outline-brand hover:bg-primary_hover focus-visible:outline-2">
        <Icon size={18} className="text-fg-quaternary" aria-hidden />
        <span className="flex-1 text-sm font-semibold text-primary">{title}</span>
        {count > 0 && <span className="rounded-full bg-brand-solid px-2 py-0.5 text-xs font-semibold text-white">{count}</span>}
        <ChevronDown size={16} className={cn('text-fg-quaternary transition', open && 'rotate-180')} aria-hidden />
      </button>
      {open && <div className="space-y-4 px-6 pb-5">{children}</div>}
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-secondary">{label}</span>
        {hint && <span className="text-xs text-tertiary">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function TriSeg({ value, onChange, yes = 'Da', no = 'Ne' }: { value: Tri; onChange: (v: Tri) => void; yes?: string; no?: string }) {
  return <Segmented<Tri | 'all'> value={value || 'all'} onChange={(v) => onChange(v === 'all' ? '' : v)} options={[{ id: 'all', label: 'Svejedno' }, { id: 'yes', label: yes }, { id: 'no', label: no }]} className="w-full [&>*]:flex-1" />;
}

function Chips<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T[]; onChange: (v: T[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])}
            className={cn('rounded-full px-3 py-1 text-xs font-semibold ring-1 transition outline-brand ring-inset focus-visible:outline-2', on ? 'bg-brand-solid text-white ring-transparent' : 'bg-primary text-secondary ring-primary hover:bg-primary_hover')}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Range({ min, max, onMin, onMax, unit, step }: { min: string; max: string; onMin: (v: string) => void; onMax: (v: string) => void; unit: string; step?: string }) {
  return (
    <div className="flex items-center gap-2">
      <Input type="number" inputMode="decimal" step={step} value={min} onChange={(e) => onMin(e.target.value)} placeholder="od" aria-label={`Od (${unit})`} />
      <span className="text-tertiary">–</span>
      <Input type="number" inputMode="decimal" step={step} value={max} onChange={(e) => onMax(e.target.value)} placeholder="do" aria-label={`Do (${unit})`} />
      <span className="w-14 shrink-0 text-xs text-tertiary">{unit}</span>
    </div>
  );
}

const EXPIRY_OPTIONS: { id: ExpiryState | 'all'; label: string }[] = [
  { id: 'all', label: 'Svejedno' },
  { id: 'has', label: 'Ima' },
  { id: 'none', label: 'Nema' },
  { id: 'valid', label: 'Važi' },
  { id: 'expiring', label: 'Ističe' },
  { id: 'expired', label: 'Isteklo' },
];

export function VehicleFilterPanel({
  open,
  onClose,
  value: f,
  onChange,
  resultCount,
  total,
  groups,
  employees,
  devices,
}: {
  open: boolean;
  onClose: () => void;
  value: VehicleFilter;
  onChange: (f: VehicleFilter) => void;
  resultCount: number;
  total: number;
  groups: Group[];
  employees: Employee[];
  devices: GpsDevice[];
}) {
  const set = <K extends keyof VehicleFilter>(k: K, v: VehicleFilter[K]) => onChange({ ...f, [k]: v });
  const setEq = (id: EquipmentId, v: ExpiryState) => onChange({ ...f, equipment: { ...f.equipment, [id]: v } });

  const groupOpts: Option[] = groups.map((g) => ({ value: g.id, label: g.name }));
  const driverOpts: Option[] = [{ value: '__none', label: '— bez vozača —' }, ...employees.map((e) => ({ value: e.id, label: `${e.firstName} ${e.lastName}`, hint: e.position }))];
  const models = [...new Set(devices.map((d) => d.model))].sort();
  const operators = [...new Set(devices.map((d) => d.simOperator).filter(Boolean))].sort();

  const c = (...keys: (keyof VehicleFilter)[]) =>
    keys.filter((k) => {
      const v = f[k];
      return Array.isArray(v) ? v.length > 0 : typeof v === 'boolean' ? v : typeof v === 'object' ? Object.values(v).some(Boolean) : v !== '' && v !== EMPTY_FILTER[k];
    }).length;
  const eqCount = Object.values(f.equipment).filter(Boolean).length + (f.registration ? 1 : 0);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="md"
      title={<span className="inline-flex items-center gap-2"><SlidersHorizontal size={18} /> Napredni filter vozila</span>}
      subtitle={`Prikazano ${resultCount} od ${total} vozila`}
      footer={
        <div className="flex w-full items-center gap-3">
          <Button variant="outline" icon={X} onClick={() => onChange({ ...EMPTY_FILTER, maintDays: f.maintDays, expiryDays: f.expiryDays })}>Poništi sve</Button>
          <span className="flex-1" />
          <Button variant="primary" onClick={onClose}>Prikaži {resultCount} vozila</Button>
        </div>
      }
    >
      <div>
        <Section icon={Car} title="Vozilo" count={c('groups', 'types', 'status', 'yearMin', 'yearMax')} defaultOpen>
          <Row label="Grupe"><MultiSelect options={groupOpts} value={f.groups} onChange={(v) => set('groups', v)} placeholder="Sve grupe" /></Row>
          <Row label="Tip vozila"><Chips options={(Object.keys(VEHICLE_TYPE_LABELS) as VehicleType[]).map((t) => ({ id: t, label: VEHICLE_TYPE_LABELS[t] }))} value={f.types} onChange={(v) => set('types', v)} /></Row>
          <Row label="Status vozila">
            <Segmented<'all' | 'active' | 'inactive'> value={f.status || 'all'} onChange={(v) => set('status', v === 'all' ? '' : v)} options={[{ id: 'all', label: 'Sva' }, { id: 'active', label: 'Aktivna' }, { id: 'inactive', label: 'Neaktivna' }]} className="w-full [&>*]:flex-1" />
          </Row>
          <Row label="Godište"><Range min={f.yearMin} max={f.yearMax} onMin={(v) => set('yearMin', v)} onMax={(v) => set('yearMax', v)} unit="god." /></Row>
        </Section>

        <Section icon={User} title="Vozač" count={c('drivers')}>
          <Row label="Vozači"><MultiSelect options={driverOpts} value={f.drivers} onChange={(v) => set('drivers', v)} placeholder="Svi vozači" /></Row>
          <Row label="Traži po">
            <Segmented<VehicleFilter['driverMode']> value={f.driverMode} onChange={(v) => set('driverMode', v)} options={[{ id: 'any', label: 'Oba' }, { id: 'default', label: 'Podrazumevani' }, { id: 'current', label: 'Trenutni (RFID)' }]} className="w-full [&>*]:flex-1" />
          </Row>
        </Section>

        <Section icon={Gauge} title="Kilometraža, normativ i gorivo" count={c('odoMin', 'odoMax', 'normMin', 'normMax', 'fuelMin', 'fuelMax', 'rpm', 'fuelData')}>
          <Row label="Kilometraža"><Range min={f.odoMin} max={f.odoMax} onMin={(v) => set('odoMin', v)} onMax={(v) => set('odoMax', v)} unit="km" /></Row>
          <Row label="Normativ potrošnje"><Range min={f.normMin} max={f.normMax} onMin={(v) => set('normMin', v)} onMax={(v) => set('normMax', v)} unit="L/100 km" step="0.1" /></Row>
          <Row label="RPM (obrtaji motora)"><TriSeg value={f.rpm} onChange={(v) => set('rpm', v)} yes="Ima RPM" no="Nema RPM" /></Row>
          <Row label="Podaci o gorivu (senzor / CAN)"><TriSeg value={f.fuelData} onChange={(v) => set('fuelData', v)} yes="Ima" no="Nema" /></Row>
          <Row label="Trenutni nivo goriva" hint="% rezervoara"><Range min={f.fuelMin} max={f.fuelMax} onMin={(v) => set('fuelMin', v)} onMax={(v) => set('fuelMax', v)} unit="%" /></Row>
        </Section>

        <Section icon={Cpu} title="GPS uređaj i SIM" count={c('gps', 'liveStates', 'deviceStatus', 'deviceModels', 'operators', 'phone', 'imei')}>
          <Row label="GPS uređaj"><TriSeg value={f.gps} onChange={(v) => set('gps', v)} yes="Ugrađen" no="Nema" /></Row>
          <Row label="Stanje vozila (GPS)">
            <Chips options={(Object.keys(VEHICLE_STATE_META) as (keyof typeof VEHICLE_STATE_META)[]).map((s) => ({ id: s, label: VEHICLE_STATE_META[s].label }))} value={f.liveStates} onChange={(v) => set('liveStates', v)} />
          </Row>
          <Row label="Status uređaja">
            <Chips options={(['online', 'offline', 'warning', 'faulty'] as DeviceStatus[]).map((s) => ({ id: s, label: DEVICE_STATUS[s].label }))} value={f.deviceStatus} onChange={(v) => set('deviceStatus', v)} />
          </Row>
          <Row label="Model uređaja"><MultiSelect options={models.map((m) => ({ value: m, label: m }))} value={f.deviceModels} onChange={(v) => set('deviceModels', v)} placeholder="Svi modeli" /></Row>
          <Row label="SIM operater"><Chips options={[...operators.map((o) => ({ id: o, label: o })), { id: '__none', label: 'Bez SIM' }]} value={f.operators} onChange={(v) => set('operators', v)} /></Row>
          <Row label="Broj telefona (SIM)"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="npr. 064 123 ili +381 64…" /></Row>
          <Row label="IMEI"><Input value={f.imei} onChange={(e) => set('imei', e.target.value)} placeholder="deo IMEI broja" className="font-mono" /></Row>
        </Section>

        <Section icon={KeyRound} title="Imobilizator" count={c('immobilizer', 'immobilizerActive')}>
          <Row label="Imobilizator"><TriSeg value={f.immobilizer} onChange={(v) => set('immobilizer', v)} yes="Ima" no="Nema" /></Row>
          <Row label="Aktiviran (blokada paljenja)"><TriSeg value={f.immobilizerActive} onChange={(v) => set('immobilizerActive', v)} yes="Aktiviran" no="Nije aktiviran" /></Row>
        </Section>

        <Section icon={Wrench} title="Održavanje" count={c('maintenance', 'maintPriority', 'maintCategories')}>
          <Row label="Stanje održavanja">
            <Select value={f.maintenance} onChange={(e) => set('maintenance', e.target.value as VehicleFilter['maintenance'])}>
              <option value="">Svejedno</option>
              <option value="needs">Potrebno održavanje (kasni ili uskoro)</option>
              <option value="overdue">Održavanje kasni</option>
              <option value="due_within">Održavanje u narednom periodu</option>
              <option value="any_open">Ima otvoren zadatak održavanja</option>
              <option value="none_open">Nema otvorenih zadataka</option>
            </Select>
          </Row>
          <Row label="Period „uskoro”" hint="po datumu ili 1.000 km do servisa">
            <Segmented<string> value={String(f.maintDays)} onChange={(v) => set('maintDays', Number(v))} options={['7', '14', '30', '60', '90'].map((d) => ({ id: d, label: `${d} d` }))} className="w-full [&>*]:flex-1" />
          </Row>
          <Row label="Prioritet"><Chips options={[{ id: 'high', label: 'Visok' }, { id: 'medium', label: 'Srednji' }, { id: 'low', label: 'Nizak' }]} value={f.maintPriority} onChange={(v) => set('maintPriority', v)} /></Row>
          <Row label="Vrsta održavanja"><MultiSelect options={Object.entries(MAINTENANCE_CATEGORY_LABELS).map(([k, l]) => ({ value: k, label: l }))} value={f.maintCategories} onChange={(v) => set('maintCategories', v)} placeholder="Sve vrste" /></Row>
        </Section>

        <Section icon={CircleDot} title="Gume" count={c('tireSeason', 'tireLowTread', 'tireStoredSets')}>
          <Row label="Montiran komplet">
            <Select value={f.tireSeason} onChange={(e) => set('tireSeason', e.target.value as VehicleFilter['tireSeason'])}>
              <option value="">Svejedno</option>
              <option value="Letnji">Letnji</option>
              <option value="Zimski">Zimski</option>
              <option value="Celogodišnji">Celogodišnji</option>
              <option value="none">Nema montiran komplet</option>
            </Select>
          </Row>
          <Row label="Demontiran komplet na lageru"><TriSeg value={f.tireStoredSets} onChange={(v) => set('tireStoredSets', v)} yes="Ima" no="Nema" /></Row>
          <Switch checked={f.tireLowTread} onChange={(v) => set('tireLowTread', v)} label="Samo vozila sa istrošenim gumama (dubina šare ispod minimuma)" />
        </Section>

        <Section icon={ShieldCheck} title="Osiguranje, registracija i oprema" count={eqCount}>
          <Row label="„Ističe” u narednih">
            <Segmented<string> value={String(f.expiryDays)} onChange={(v) => set('expiryDays', Number(v))} options={['7', '14', '30', '60', '90'].map((d) => ({ id: d, label: `${d} d` }))} className="w-full [&>*]:flex-1" />
          </Row>
          <Row label="Registracija">
            <Segmented<string> value={f.registration || 'all'} onChange={(v) => set('registration', (v === 'all' ? '' : v) as VehicleFilter['registration'])} options={[{ id: 'all', label: 'Svejedno' }, { id: 'valid', label: 'Važi' }, { id: 'expiring', label: 'Ističe' }, { id: 'expired', label: 'Istekla' }]} className="w-full [&>*]:flex-1" />
          </Row>
          {EQUIPMENT.map((e) => (
            <Row key={e.id} label={e.label}>
              <Segmented<string> value={f.equipment[e.id] || 'all'} onChange={(v) => setEq(e.id, (v === 'all' ? '' : v) as ExpiryState)} options={EXPIRY_OPTIONS.filter((o) => e.id !== 'branding' || !['valid', 'expiring', 'expired'].includes(o.id))} className="w-full [&>*]:flex-1" />
            </Row>
          ))}
        </Section>
      </div>
    </Drawer>
  );
}
