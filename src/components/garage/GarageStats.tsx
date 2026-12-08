import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { format, startOfDay, startOfMonth, subDays, subMonths } from 'date-fns';
import { AlertTriangle, BarChart3, Fuel, MapPinned, ReceiptText, ScanLine } from 'lucide-react';
import { Badge, Button, Card, CardHeader, DataTable, Segmented, Select, cn, type Column } from '@/components/ui';
import { useLookups, useScope } from '@/hooks/useScope';
import { useChecks } from '@/hooks/useChecks';
import { useDb } from '@/store/db';
import { useSession } from '@/store/session';
import { useUi } from '@/store/ui';
import { FUEL_TRANSACTIONS, TOLL_PASSES } from '@/lib/seed';
import { tagLabel, type CheckStatus, type FuelCheck, type TollCheck } from '@/lib/checks';
import { fmtDateTime, fmtNum } from '@/lib/format';
import type { InventoryCategory, InventoryItem } from '@/types';

const fmtRsd = (v: number) => `${fmtNum(Math.round(v), 0)} RSD`;
const tip = { contentStyle: { borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 } };
const axis = { tick: { fontSize: 11, fill: '#94a3b8' }, axisLine: false, tickLine: false } as const;

interface CostEntry { date: string; amount: number; vehicleId: string | null }

/** Where the money is for each garage page: an amount attribute and the date it was spent. */
const ATTR_COSTS: Partial<Record<InventoryCategory, { amount: string; date: string; title: string; what: string }>> = {
  tires: { amount: 'price', date: 'purchasedAt', title: 'Nabavka guma', what: 'kupljenih guma' },
  tire_sets: { amount: 'price', date: 'purchasedAt', title: 'Nabavka guma za komplete', what: 'kupljenih guma' },
  insurance: { amount: 'premium', date: 'validFrom', title: 'Premije osiguranja', what: 'polisa' },
  service_records: { amount: 'cost', date: 'date', title: 'Troškovi servisa', what: 'servisa' },
  defects: { amount: 'estimatedCost', date: 'reportedAt', title: 'Procenjeni troškovi kvarova', what: 'kvarova' },
  first_aid: { amount: 'price', date: 'purchasedAt', title: 'Nabavka kompleta prve pomoći', what: 'kompleta' },
  fire_equipment: { amount: 'inspectionCost', date: 'lastInspection', title: 'Pregledi PP aparata', what: 'pregleda' },
  branding: { amount: 'cost', date: 'appliedAt', title: 'Troškovi brendiranja', what: 'radova' },
};

export const hasCostStats = (c: InventoryCategory) => c in ATTR_COSTS || c === 'toll_tags' || c === 'fuel_cards';

function useCostEntries(category: InventoryCategory): { entries: CostEntry[]; title: string; what: string } {
  const scope = useScope();
  const all = useDb((s) => s.db.inventory);
  const checks = useChecks();
  return useMemo(() => {
    if (category === 'toll_tags') {
      const tags = new Set(scope.inventory.filter((i) => i.category === 'toll_tags').map((i) => i.id));
      return { title: 'Putarina (TAG)', what: 'naplata', entries: TOLL_PASSES.filter((p) => p.amount > 0 && tags.has(p.tagId)).map((p) => ({ date: p.timestamp, amount: p.amount, vehicleId: checks.tollByPass.get(p.id)?.vehicleId ?? null })) };
    }
    if (category === 'fuel_cards') {
      return { title: 'Gorivo po karticama', what: 'točenja', entries: FUEL_TRANSACTIONS.filter((t) => scope.vehicleIds.has(t.vehicleId)).map((t) => ({ date: t.timestamp, amount: t.amount, vehicleId: t.vehicleId })) };
    }
    const cfg = ATTR_COSTS[category]!;
    const ids = new Set(scope.inventory.map((i) => i.id));
    let items: InventoryItem[] = all.filter((i) => ids.has(i.id) && i.category === category);
    if (category === 'tire_sets') items = all.filter((i) => ids.has(i.id) && i.category === 'tires' && i.setId);
    return {
      title: cfg.title,
      what: cfg.what,
      entries: items.filter((i) => Number(i.attributes[cfg.amount]) > 0 && typeof i.attributes[cfg.date] === 'string').map((i) => ({ date: String(i.attributes[cfg.date]), amount: Number(i.attributes[cfg.amount]), vehicleId: i.vehicleId })),
    };
  }, [category, scope, all, checks]);
}

/** Spending over time for a garage page: monthly (12 months) or daily (30 days), with totals and top vehicles. */
export function CostStats({ category }: { category: InventoryCategory }) {
  const { entries, title, what } = useCostEntries(category);
  const lk = useLookups();
  const theme = useSession((s) => s.theme);
  const [period, setPeriod] = useState<'12m' | '30d'>(category === 'toll_tags' || category === 'fuel_cards' ? '30d' : '12m');
  const data = useMemo(() => {
    const now = new Date();
    const buckets: { key: string; label: string; from: number; to: number; amount: number; count: number }[] = [];
    if (period === '12m') {
      for (let i = 11; i >= 0; i--) {
        const from = startOfMonth(subMonths(now, i));
        const to = startOfMonth(subMonths(now, i - 1));
        buckets.push({ key: format(from, 'yyyy-MM'), label: format(from, 'MM/yy'), from: from.getTime(), to: to.getTime(), amount: 0, count: 0 });
      }
    } else {
      for (let i = 29; i >= 0; i--) {
        const from = startOfDay(subDays(now, i));
        buckets.push({ key: format(from, 'yyyy-MM-dd'), label: format(from, 'dd.MM.'), from: from.getTime(), to: from.getTime() + 86400000, amount: 0, count: 0 });
      }
    }
    const byVehicle = new Map<string, number>();
    for (const e of entries) {
      const ts = new Date(e.date).getTime();
      const b = buckets.find((x) => ts >= x.from && ts < x.to);
      if (!b) continue;
      b.amount += e.amount;
      b.count += 1;
      if (e.vehicleId) byVehicle.set(e.vehicleId, (byVehicle.get(e.vehicleId) ?? 0) + e.amount);
    }
    const total = buckets.reduce((s, b) => s + b.amount, 0);
    const count = buckets.reduce((s, b) => s + b.count, 0);
    const top = [...byVehicle.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { buckets, total, count, top, last: buckets[buckets.length - 1] };
  }, [entries, period]);
  const grid = theme === 'dark' ? '#334155' : '#e2e8f0';
  const avg = data.total / (period === '12m' ? 12 : 30);
  return (
    <Card className="mb-5">
      <CardHeader
        title={title}
        subtitle={`Potrošnja ${period === '12m' ? 'po mesecima, poslednjih 12 meseci' : 'po danima, poslednjih 30 dana'}`}
        icon={BarChart3}
        actions={<Segmented options={[{ id: '12m', label: '12 meseci' }, { id: '30d', label: '30 dana' }]} value={period} onChange={setPeriod} />}
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
        <div>
          <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Kpi label="Ukupno u periodu" value={fmtRsd(data.total)} />
            <Kpi label={period === '12m' ? 'Ovaj mesec' : 'Danas'} value={fmtRsd(data.last?.amount ?? 0)} />
            <Kpi label={period === '12m' ? 'Prosek mesečno' : 'Prosek dnevno'} value={fmtRsd(avg)} />
            <Kpi label={`Broj ${what}`} value={fmtNum(data.count, 0)} />
          </div>
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={data.buckets} margin={{ left: 8, right: 8, top: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                <XAxis dataKey="label" {...axis} interval={period === '30d' ? 3 : 0} />
                <YAxis {...axis} width={56} tickFormatter={(v: number) => (v >= 1e6 ? `${fmtNum(v / 1e6, 1)} M` : v >= 1000 ? `${fmtNum(v / 1000, 0)} k` : String(v))} />
                <Tooltip {...tip} formatter={(v: number) => [fmtRsd(v), 'Potrošeno']} labelFormatter={(l) => (period === '12m' ? `Mesec ${l}` : String(l))} />
                <Bar dataKey="amount" fill="#2b7fff" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div>
          <div className="mb-2 text-xs font-semibold text-tertiary">Najveća potrošnja po vozilu</div>
          <ul className="space-y-2">
            {data.top.map(([vid, amount]) => (
              <li key={vid}>
                <div className="flex justify-between text-sm"><b className="font-semibold text-primary">{lk.reg(vid)}</b><span className="tabular-nums text-secondary">{fmtRsd(amount)}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-secondary"><div className="h-full rounded-full bg-brand-solid" style={{ width: `${(amount / (data.top[0]?.[1] || 1)) * 100}%` }} /></div>
              </li>
            ))}
            {data.top.length === 0 && <li className="text-sm text-tertiary">Nema troškova u periodu.</li>}
          </ul>
        </div>
      </div>
    </Card>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-secondary px-3 py-2">
      <div className="text-xs text-tertiary">{label}</div>
      <div className="mt-0.5 truncate text-md font-semibold tabular-nums text-primary">{value}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Show a derived event on the tracking map                            */
/* ------------------------------------------------------------------ */

export function useShowOnMap() {
  const nav = useNavigate();
  const set = useUi((s) => s.set);
  const setFilters = useUi((s) => s.setFilters);
  const checks = useChecks();
  return (refId: string, prefer: 'tm' | 'tl' | 'fm' | 'fn' | 'tb') => {
    const e = checks.events.find((x) => x.refId === refId && x.id.startsWith(prefer)) ?? checks.events.find((x) => x.refId === refId);
    if (!e) return false;
    const day = format(new Date(e.timestamp), 'yyyy-MM-dd');
    setFilters({ dateFrom: day, dateTo: day });
    set({ selectedVehicleIds: [e.vehicleId], reportPanelOpen: true, reportTab: 'routes', selectedRouteId: e.routeId, highlightEventId: e.id, highlightPoint: null, playing: false, cursor: null });
    nav('/map');
    return true;
  };
}

const CHECK_BADGE: Record<CheckStatus | 'no_refuel', { label: string; tone: 'green' | 'red' | 'slate' | 'amber' }> = {
  ok: { label: 'U redu', tone: 'green' },
  mismatch: { label: 'Odstupa', tone: 'red' },
  no_gps: { label: 'Bez GPS podataka', tone: 'slate' },
  no_refuel: { label: 'Bez točenja', tone: 'red' },
};

/* ------------------------------------------------------------------ */
/* TAG: toll passes                                                    */
/* ------------------------------------------------------------------ */

export function TollPassesPanel({ tagId }: { tagId?: string }) {
  const scope = useScope();
  const lk = useLookups();
  const checks = useChecks();
  const show = useShowOnMap();
  const [status, setStatus] = useState<'' | 'mismatch' | 'ok'>('');
  const tags = useMemo(() => new Set(scope.inventory.filter((i) => i.category === 'toll_tags').map((i) => i.id)), [scope.inventory]);
  const rows = checks.toll.filter((c) => tags.has(c.pass.tagId) && (!tagId || c.pass.tagId === tagId) && (!status || c.status === status));
  const suspicious = useMemo(() => {
    const trips = new Map<string, TollCheck[]>();
    for (const c of checks.toll) if (c.status === 'mismatch' && tags.has(c.pass.tagId) && (!tagId || c.pass.tagId === tagId)) trips.set(c.tripId, [...(trips.get(c.tripId) ?? []), c]);
    return [...trips.values()].sort((a, b) => b[0].pass.timestamp.localeCompare(a[0].pass.timestamp));
  }, [checks, tags, tagId]);
  const cols: Column<TollCheck>[] = [
    { key: 't', header: 'Vreme', render: (c) => fmtDateTime(c.pass.timestamp), sortValue: (c) => c.pass.timestamp },
    { key: 'tag', header: 'TAG', render: (c) => <span className="font-mono text-xs">{c.pass.tagNumber}</span>, sortValue: (c) => c.pass.tagNumber, hideOnMobile: true },
    { key: 'veh', header: 'Zaduženo vozilo', render: (c) => <b className="font-semibold">{lk.reg(c.vehicleId)}</b>, sortValue: (c) => lk.reg(c.vehicleId) },
    { key: 'st', header: 'Naplatna stanica', render: (c) => <span>{c.pass.station} <span className="text-xs text-tertiary">· {c.pass.kind === 'entry' ? 'ulaz' : 'izlaz'}</span></span>, sortValue: (c) => c.pass.station },
    { key: 'rel', header: 'Relacija', render: (c) => (c.pass.kind === 'exit' && c.pass.entryStation ? `${c.pass.entryStation} → ${c.pass.station} · ${fmtNum(c.pass.distanceKm ?? 0, 0)} km` : '—'), hideOnMobile: true },
    { key: 'amt', header: 'Iznos', render: (c) => (c.pass.amount ? fmtRsd(c.pass.amount) : '—'), sortValue: (c) => c.pass.amount, align: 'right' },
    {
      key: 'chk',
      header: 'Provera sa GPS-om',
      render: (c) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <Badge tone={CHECK_BADGE[c.status].tone}>{c.status === 'mismatch' ? `Van rute · ${fmtNum(c.distanceKm ?? 0, 1)} km` : CHECK_BADGE[c.status].label}</Badge>
          {c.likelyVehicleId && <span className="text-xs text-tertiary">u vozilu <b className="font-semibold text-secondary">{lk.reg(c.likelyVehicleId)}</b></span>}
        </span>
      ),
      sortValue: (c) => c.status,
    },
  ];
  return (
    <>
      {suspicious.length > 0 && (
        <Card className="mb-5 ring-error-subtle">
          <CardHeader title="TAG očitan van rute vozila" subtitle="TAG je registrovan na naplatnoj stanici gde zaduženo vozilo prema GPS-u nije bilo – verovatno je premešten bez evidencije" icon={AlertTriangle} />
          <ul className="divide-y divide-secondary">
            {suspicious.slice(0, 8).map((cs) => {
              const entry = cs.find((c) => c.pass.kind === 'entry') ?? cs[0];
              const exit = cs.find((c) => c.pass.kind === 'exit');
              const likely = cs.find((c) => c.likelyVehicleId)?.likelyVehicleId;
              return (
                <li key={entry.tripId} className="flex flex-wrap items-center gap-3 py-2.5">
                  <ScanLine size={16} className="text-utility-purple-600" aria-hidden />
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="font-medium text-primary">{tagLabel(entry.pass.tagNumber)} · zaduženo na <b>{lk.reg(entry.vehicleId)}</b>{likely && <> · stvarno u vozilu <b>{lk.reg(likely)}</b></>}</div>
                    <div className="text-xs text-tertiary">{fmtDateTime(entry.pass.timestamp)} · {entry.pass.station}{exit ? ` → ${exit.pass.station}` : ''} · zaduženo vozilo je bilo {fmtNum(Math.max(...cs.map((c) => c.distanceKm ?? 0)), 1)} km dalje</div>
                  </div>
                  <Button size="sm" variant="outline" icon={MapPinned} onClick={() => show(entry.pass.id, 'tm')}>Na mapi</Button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <Card padded={false} className="mb-5">
        <div className="p-5 pb-0"><CardHeader title="Prolazi kroz naplatne stanice" subtitle="Očitavanja TAG uređaja upoređena sa GPS pozicijom zaduženog vozila" icon={ScanLine} /></div>
        <DataTable
          rows={rows}
          columns={cols}
          rowKey={(c) => c.pass.id}
          dense
          pageSize={10}
          initialSort={{ key: 't', dir: 'desc' }}
          onRowClick={(c) => (c.status !== 'no_gps' ? show(c.pass.id, c.status === 'mismatch' ? 'tm' : 'tl') : undefined)}
          searchText={(c) => `${c.pass.tagNumber} ${c.pass.station} ${c.pass.entryStation ?? ''} ${lk.reg(c.vehicleId)} ${lk.reg(c.likelyVehicleId)}`}
          searchPlaceholder="Stanica, TAG, registracija…"
          toolbar={
            <Select inputSize="sm" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-44!" aria-label="Provera">
              <option value="">Sva očitavanja</option>
              <option value="mismatch">Samo van rute</option>
              <option value="ok">Potvrđena GPS-om</option>
            </Select>
          }
        />
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Fuel cards: transactions vs. tank sensor                            */
/* ------------------------------------------------------------------ */

export function FuelTransactionsPanel({ cardId }: { cardId?: string }) {
  const scope = useScope();
  const lk = useLookups();
  const checks = useChecks();
  const show = useShowOnMap();
  const [status, setStatus] = useState<'' | 'bad' | 'ok'>('');
  const rows = checks.fuel.filter((c) => scope.vehicleIds.has(c.tx.vehicleId) && (!cardId || c.tx.cardId === cardId) && (!status || (status === 'bad' ? c.status === 'mismatch' || c.status === 'no_refuel' : c.status === 'ok')));
  const bad = checks.fuel.filter((c) => scope.vehicleIds.has(c.tx.vehicleId) && (!cardId || c.tx.cardId === cardId) && (c.status === 'mismatch' || c.status === 'no_refuel'));
  const cols: Column<FuelCheck>[] = [
    { key: 't', header: 'Vreme', render: (c) => fmtDateTime(c.tx.timestamp), sortValue: (c) => c.tx.timestamp },
    { key: 'card', header: 'Kartica', render: (c) => <span className="text-xs"><span className="font-mono">{c.tx.cardNumber}</span> · {c.tx.provider}</span>, hideOnMobile: true },
    { key: 'veh', header: 'Vozilo', render: (c) => <b className="font-semibold">{lk.reg(c.tx.vehicleId)}</b>, sortValue: (c) => lk.reg(c.tx.vehicleId) },
    { key: 'st', header: 'Pumpa', render: (c) => <span className="block max-w-[200px] truncate" title={c.tx.address}>{c.tx.station}</span>, hideOnMobile: true },
    { key: 'l', header: 'Po računu', render: (c) => `${fmtNum(c.tx.liters, 1)} L`, sortValue: (c) => c.tx.liters, align: 'right' },
    { key: 's', header: 'Senzor', render: (c) => (c.sensorLiters != null ? `${fmtNum(c.sensorLiters, 1)} L` : '—'), sortValue: (c) => c.sensorLiters, align: 'right' },
    { key: 'd', header: 'Razlika', render: (c) => (c.diff != null ? <span className={cn('font-semibold tabular-nums', c.status === 'mismatch' ? 'text-error-primary' : 'text-tertiary')}>{c.diff > 0 ? '+' : ''}{fmtNum(c.diff, 1)} L</span> : '—'), sortValue: (c) => c.diff, align: 'right' },
    { key: 'a', header: 'Iznos', render: (c) => fmtRsd(c.tx.amount), sortValue: (c) => c.tx.amount, align: 'right', hideOnMobile: true },
    { key: 'chk', header: 'Provera', render: (c) => <Badge tone={CHECK_BADGE[c.status].tone}>{CHECK_BADGE[c.status].label}</Badge>, sortValue: (c) => c.status },
  ];
  return (
    <>
      {bad.length > 0 && (
        <Card className="mb-5">
          <CardHeader title="Računi koji ne odgovaraju točenju" subtitle="Litraža sa računa (API izdavaoca kartice) upoređena sa senzorom nivoa goriva u vozilu" icon={ReceiptText} />
          <ul className="divide-y divide-secondary">
            {bad.sort((a, b) => b.tx.timestamp.localeCompare(a.tx.timestamp)).map((c) => (
              <li key={c.tx.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <Fuel size={16} className="text-warning-primary" aria-hidden />
                <div className="min-w-0 flex-1 text-sm">
                  <div className="font-medium text-primary">
                    <b>{lk.reg(c.tx.vehicleId)}</b> · {c.status === 'mismatch' ? <>račun {fmtNum(c.tx.liters, 1)} L, u rezervoar {fmtNum(c.sensorLiters ?? 0, 1)} L – razlika <b className="text-error-primary">{fmtNum(c.diff ?? 0, 1)} L</b></> : <>kartica zadužena {fmtNum(c.tx.liters, 1)} L, a vozilo nije točilo</>}
                  </div>
                  <div className="text-xs text-tertiary">{fmtDateTime(c.tx.timestamp)} · {c.tx.station} · račun {c.tx.receiptNo} · {fmtRsd(c.tx.amount)}</div>
                </div>
                <Button size="sm" variant="outline" icon={MapPinned} onClick={() => show(c.tx.id, c.status === 'mismatch' ? 'fm' : 'fn')}>Na mapi</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card padded={false} className="mb-5">
        <div className="p-5 pb-0"><CardHeader title="Transakcije gorivnih kartica" subtitle="Podaci izdavaoca kartice (API) – litraža i iznos sa računa" icon={Fuel} /></div>
        <DataTable
          rows={rows}
          columns={cols}
          rowKey={(c) => c.tx.id}
          dense
          pageSize={10}
          initialSort={{ key: 't', dir: 'desc' }}
          onRowClick={(c) => (c.status === 'mismatch' || c.status === 'no_refuel' ? show(c.tx.id, c.status === 'mismatch' ? 'fm' : 'fn') : undefined)}
          searchText={(c) => `${c.tx.cardNumber} ${c.tx.station} ${c.tx.address} ${c.tx.receiptNo} ${lk.reg(c.tx.vehicleId)}`}
          searchPlaceholder="Pumpa, račun, registracija…"
          toolbar={
            <Select inputSize="sm" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-44!" aria-label="Provera">
              <option value="">Sve transakcije</option>
              <option value="bad">Samo odstupanja</option>
              <option value="ok">Potvrđene senzorom</option>
            </Select>
          }
        />
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Expiring items per month (dashboard)                                */
/* ------------------------------------------------------------------ */

const EXPIRY_CATS: { id: InventoryCategory | 'registration'; label: string }[] = [
  { id: 'first_aid', label: 'Prva pomoć' },
  { id: 'fire_equipment', label: 'PP aparati (pregled)' },
  { id: 'insurance', label: 'Osiguranje' },
  { id: 'toll_tags', label: 'TAG uređaji' },
  { id: 'fuel_cards', label: 'Gorivne kartice' },
  { id: 'registration', label: 'Registracija vozila' },
];
const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'];

export function ExpiryOverview() {
  const scope = useScope();
  const lk = useLookups();
  const nav = useNavigate();
  const now = new Date();
  const [month, setMonth] = useState(format(now, 'yyyy-MM'));
  const [cat, setCat] = useState<string>('');
  const options = useMemo(() => Array.from({ length: 15 }, (_, i) => subMonths(startOfMonth(now), 2 - i)).map((d) => ({ key: format(d, 'yyyy-MM'), label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}` })), []); // eslint-disable-line react-hooks/exhaustive-deps
  const items = useMemo(() => {
    const out: { id: string; cat: string; name: string; vehicleId: string | null; date: string; link: string }[] = [];
    for (const i of scope.inventory) if (i.validUntil && EXPIRY_CATS.some((c) => c.id === i.category)) out.push({ id: i.id, cat: i.category, name: i.name, vehicleId: i.vehicleId, date: i.validUntil, link: `/garage/${i.category}` });
    for (const v of scope.vehicles) if (v.registrationExpiry) out.push({ id: `reg-${v.id}`, cat: 'registration', name: `Registracija – ${v.registration}`, vehicleId: v.id, date: v.registrationExpiry, link: `/garage/vehicles/${v.id}` });
    return out.filter((x) => format(new Date(x.date), 'yyyy-MM') === month).sort((a, b) => a.date.localeCompare(b.date));
  }, [scope, month]);
  const counts = EXPIRY_CATS.map((c) => ({ ...c, n: items.filter((i) => i.cat === c.id).length }));
  const list = items.filter((i) => !cat || i.cat === cat);
  const today = startOfDay(now).getTime();
  return (
    <Card className="mt-5">
      <CardHeader
        title="Rokovi i isticanja"
        subtitle="Šta ističe u izabranom mesecu – prva pomoć, PP aparati, polise, TAG uređaji, kartice, registracija"
        icon={AlertTriangle}
        actions={
          <Select inputSize="sm" value={month} onChange={(e) => setMonth(e.target.value)} className="w-48!" aria-label="Mesec">
            {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </Select>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {counts.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCat(cat === c.id ? '' : c.id)}
            className={cn('rounded-lg px-3 py-2.5 text-left ring-1 ring-inset outline-brand transition focus-visible:outline-2', cat === c.id ? 'bg-brand-primary ring-brand' : 'ring-secondary hover:bg-primary_hover', c.n === 0 && 'opacity-60')}
          >
            <div className="text-xs text-tertiary">{c.label}</div>
            <div className={cn('text-display-xs font-semibold tabular-nums', c.n ? 'text-primary' : 'text-quaternary')}>{c.n}</div>
          </button>
        ))}
      </div>
      <ul className="grid gap-x-6 gap-y-1 lg:grid-cols-2">
        {list.slice(0, 20).map((i) => {
          const past = new Date(i.date).getTime() < today;
          return (
            <li key={i.id}>
              <button type="button" onClick={() => nav(i.link)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left outline-brand hover:bg-primary_hover focus-visible:outline-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-primary">{i.name}</div>
                  <div className="text-xs text-tertiary">{EXPIRY_CATS.find((c) => c.id === i.cat)?.label}{i.vehicleId && i.cat !== 'registration' ? ` · ${lk.reg(i.vehicleId)}` : ''}</div>
                </div>
                <Badge tone={past ? 'red' : 'amber'}>{format(new Date(i.date), 'dd.MM.yyyy.')}{past ? ' · isteklo' : ''}</Badge>
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className="py-6 text-center text-sm text-tertiary lg:col-span-2">U ovom mesecu ništa ne ističe.</li>}
        {list.length > 20 && <li className="px-2 text-xs text-tertiary lg:col-span-2">i još {list.length - 20}…</li>}
      </ul>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* GPS devices per model                                               */
/* ------------------------------------------------------------------ */

export function GpsModelChart() {
  const scope = useScope();
  const theme = useSession((s) => s.theme);
  const data = useMemo(() => {
    const m = new Map<string, { model: string; working: number; faulty: number; installed: number; stock: number }>();
    for (const d of scope.devices) {
      const r = m.get(d.model) ?? { model: d.model, working: 0, faulty: 0, installed: 0, stock: 0 };
      if (d.vehicleId) r.installed++;
      if (d.status === 'online') r.working++;
      else if (d.status === 'stock') r.stock++;
      else r.faulty++;
      m.set(d.model, r);
    }
    return [...m.values()].sort((a, b) => a.model.localeCompare(b.model));
  }, [scope.devices]);
  const SERIES = [
    { key: 'working', label: 'Funkcioniše', color: '#17b26a' },
    { key: 'faulty', label: 'U kvaru / ne javlja se', color: '#f04438' },
    { key: 'installed', label: 'Ugrađeno', color: '#2b7fff' },
    { key: 'stock', label: 'Na lageru', color: '#98a2b3' },
  ] as const;
  const grid = theme === 'dark' ? '#334155' : '#e2e8f0';
  return (
    <Card className="mb-5">
      <CardHeader title="GPS uređaji po modelu" subtitle="Koliko radi, koliko je u kvaru, koliko je ugrađeno i koliko je na lageru" icon={BarChart3} />
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-secondary">
        {SERIES.map((s) => <span key={s.key} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-xs" style={{ background: s.color }} />{s.label}</span>)}
      </div>
      <div className="h-64">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ left: -16, right: 8, top: 4 }} barGap={2}>
            <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
            <XAxis dataKey="model" {...axis} />
            <YAxis {...axis} allowDecimals={false} />
            <Tooltip {...tip} />
            {SERIES.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[3, 3, 0, 0]} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="mt-3 w-full text-sm">
        <thead><tr className="text-left text-xs text-tertiary"><th className="py-1 font-medium">Model</th>{SERIES.map((s) => <th key={s.key} className="py-1 text-right font-medium">{s.label}</th>)}<th className="py-1 text-right font-medium">Ukupno</th></tr></thead>
        <tbody>
          {data.map((r) => (
            <tr key={r.model} className="border-t border-secondary">
              <td className="py-1.5 font-medium text-primary">{r.model}</td>
              {SERIES.map((s) => <td key={s.key} className="py-1.5 text-right tabular-nums">{r[s.key]}</td>)}
              <td className="py-1.5 text-right font-semibold tabular-nums">{r.working + r.faulty + r.stock}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
