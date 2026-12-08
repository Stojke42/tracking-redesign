import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CalendarClock, Droplet, Fuel, Gauge, MapPin, Route as RouteIcon, X } from 'lucide-react';
import { Badge, Button, Card, CardHeader, DataTable, Drawer, KeyValue, MultiSelect, PageHeader, Segmented, StatCard, cn, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { ExportMenu } from '@/components/tracking/RouteTable';
import { VehicleStatusBadge } from '@/components/tracking/VehicleTree';
import { useAllEnrichedRoutes, useLookups, useScope, useScopedFuelEvents } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { useLive } from '@/store/live';
import { useSession } from '@/store/session';
import { FUEL_TRANSACTIONS } from '@/lib/seed';
import { inGroup, vehicleGroupIds } from '@/lib/scope';
import { exportRows, type ExportColumn } from '@/lib/export';
import { fmtDate, fmtDateTime, fmtNum, fmtRelative } from '@/lib/format';
import type { Vehicle, VehicleLive } from '@/types';

/** Below this share of the tank a vehicle is flagged red. */
const LOW_PCT = 20;
const DAY = 86400000;
const STORE_KEY = 'stfleet-fuel-selection';

type Status = 'low' | 'soon' | 'ok' | 'nodata';
const STATUS: Record<Status, { label: string; tone: 'red' | 'amber' | 'green' | 'slate' }> = {
  low: { label: 'Natočiti odmah', tone: 'red' },
  soon: { label: 'Natočiti uskoro', tone: 'amber' },
  ok: { label: 'Dovoljno goriva', tone: 'green' },
  nodata: { label: 'Nema podatka', tone: 'slate' },
};

export interface FuelRow {
  v: Vehicle;
  live: VehicleLive | undefined;
  hasSensor: boolean;
  liters: number;
  pct: number;
  /** actual average consumption, last 30 days (falls back to the normative) */
  cons: number;
  consFromRoutes: boolean;
  avgDailyKm: number | null;
  rangeKm: number;
  /** km until the tank drops to LOW_PCT */
  toReserveKm: number;
  daysLeft: number | null;
  daysToReserve: number | null;
  emptyAt: number | null;
  toFullL: number;
  toFullCost: number;
  lastRefuel: { at: string; liters: number; address: string } | null;
  status: Status;
}

function usePersisted<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => {
    try {
      const s = localStorage.getItem(key);
      return s ? { ...init, ...JSON.parse(s) } : init;
    } catch {
      return init;
    }
  });
  useEffect(() => localStorage.setItem(key, JSON.stringify(v)), [key, v]);
  return [v, setV] as const;
}

export function FuelPage() {
  const scope = useScope();
  const lk = useLookups();
  const nav = useNavigate();
  const positions = useLive((s) => s.positions);
  const devices = useDb((s) => s.db.gpsDevices);
  const routes = useAllEnrichedRoutes();
  const fuelEvents = useScopedFuelEvents();
  const theme = useSession((s) => s.theme);
  const [sel, setSel] = usePersisted(STORE_KEY, { vehicles: [] as string[], groups: [] as string[], view: 'all' as 'all' | 'low' | 'soon' });
  const [openId, setOpenId] = useState<string | null>(null);

  const sensor = useMemo(() => {
    const m = new Map(devices.map((d) => [d.id, d]));
    return (v: Vehicle) => !!v.gpsDeviceId && !!m.get(v.gpsDeviceId)?.supports.includes('fuel');
  }, [devices]);

  // average price per liter from card transactions of the last 60 days
  const price = useMemo(() => {
    const since = Date.now() - 60 * DAY;
    const tx = FUEL_TRANSACTIONS.filter((t) => scope.vehicleIds.has(t.vehicleId) && new Date(t.timestamp).getTime() >= since);
    const l = tx.reduce((s, t) => s + t.liters, 0);
    return l ? tx.reduce((s, t) => s + t.liters * t.pricePerLiter, 0) / l : 205;
  }, [scope.vehicleIds]);

  // per-vehicle consumption and daily mileage, from trips
  const stats = useMemo(() => {
    const now = Date.now();
    const m = new Map<string, { km30: number; l30: number; km14: number; days14: Set<string> }>();
    for (const r of routes) {
      const t = new Date(r.start).getTime();
      if (t < now - 30 * DAY) continue;
      const s = m.get(r.vehicleId) ?? { km30: 0, l30: 0, km14: 0, days14: new Set<string>() };
      s.km30 += r.distanceKm;
      s.l30 += r.fuelUsed;
      if (t >= now - 14 * DAY) {
        s.km14 += r.distanceKm;
        s.days14.add(r.start.slice(0, 10));
      }
      m.set(r.vehicleId, s);
    }
    return m;
  }, [routes]);

  const lastRefuel = useMemo(() => {
    const m = new Map<string, FuelRow['lastRefuel']>();
    for (const e of fuelEvents) {
      if (e.classification !== 'refueling') continue;
      const cur = m.get(e.vehicleId);
      if (!cur || e.timestamp > cur.at) m.set(e.vehicleId, { at: e.timestamp, liters: e.difference, address: e.address });
    }
    return m;
  }, [fuelEvents]);

  const all: FuelRow[] = useMemo(
    () =>
      scope.vehicles.map((v) => {
        const live = positions[v.id];
        const hasSensor = sensor(v) && !!live && live.state !== 'nogps';
        const tank = v.tankCapacity || 1;
        const liters = hasSensor ? live!.fuel : 0;
        const pct = (liters / tank) * 100;
        const st = stats.get(v.id);
        const consFromRoutes = !!st && st.km30 >= 50 && st.l30 > 0;
        const cons = consFromRoutes ? (st!.l30 / st!.km30) * 100 : v.normative;
        // average over the 14-day window (days without trips count too), so weekends lower it realistically
        const avgDailyKm = st && st.km14 > 0 ? st.km14 / 14 : null;
        const rangeKm = cons > 0 ? (liters / cons) * 100 : 0;
        const toReserveKm = cons > 0 ? (Math.max(0, liters - tank * (LOW_PCT / 100)) / cons) * 100 : 0;
        const daysLeft = avgDailyKm ? rangeKm / avgDailyKm : null;
        const daysToReserve = avgDailyKm ? toReserveKm / avgDailyKm : null;
        const status: Status = !hasSensor ? 'nodata' : pct <= LOW_PCT ? 'low' : daysToReserve !== null && daysToReserve < 2 ? 'soon' : 'ok';
        return {
          v, live, hasSensor, liters, pct, cons, consFromRoutes, avgDailyKm, rangeKm, toReserveKm, daysLeft, daysToReserve,
          emptyAt: daysLeft !== null ? Date.now() + daysLeft * DAY : null,
          toFullL: hasSensor ? Math.max(0, tank - liters) : 0,
          toFullCost: hasSensor ? Math.max(0, tank - liters) * price : 0,
          lastRefuel: lastRefuel.get(v.id) ?? null,
          status,
        };
      }),
    [scope.vehicles, positions, sensor, stats, lastRefuel, price],
  );

  const vehicleOpts = useMemo(() => scope.vehicles.map((v) => ({ value: v.id, label: v.registration, hint: sensor(v) ? vehicleGroupIds(v).filter((g) => scope.groupIds.has(g)).map((g) => lk.groups.get(g)?.name).join(', ') : 'bez senzora goriva' })), [scope.vehicles, scope.groupIds, sensor, lk.groups]);
  const groupOpts = useMemo(() => scope.groups.map((g) => ({ value: g.id, label: g.name, hint: String(scope.vehicles.filter((v) => inGroup(v, g.id)).length) })), [scope.groups, scope.vehicles]);

  const selected = all.filter((r) => (!sel.vehicles.length && !sel.groups.length) || sel.vehicles.includes(r.v.id) || sel.groups.some((g) => inGroup(r.v, g)));
  const withData = selected.filter((r) => r.hasSensor);
  const noData = selected.filter((r) => !r.hasSensor);
  const rows = withData.filter((r) => sel.view === 'all' || (sel.view === 'low' ? r.status === 'low' : r.status === 'low' || r.status === 'soon'));

  const low = withData.filter((r) => r.status === 'low');
  const soon = withData.filter((r) => r.status === 'soon');
  const totalL = withData.reduce((s, r) => s + r.liters, 0);
  const totalTank = withData.reduce((s, r) => s + r.v.tankCapacity, 0);
  const avgRange = withData.length ? withData.reduce((s, r) => s + r.rangeKm, 0) / withData.length : 0;
  const toFull = withData.reduce((s, r) => s + r.toFullCost, 0);

  const grid = theme === 'dark' ? '#334155' : '#e2e8f0';
  const axis = theme === 'dark' ? '#94a3b8' : '#64748b';
  const chartData = [...withData].sort((a, b) => a.pct - b.pct).map((r) => ({ id: r.v.id, reg: r.v.registration, pct: Math.round(r.pct), liters: Math.round(r.liters), range: Math.round(r.rangeKm) }));

  const cols: Column<FuelRow>[] = [
    {
      key: 'veh',
      header: 'Vozilo',
      render: (r) => (
        <div>
          <div className="font-semibold text-primary">{r.v.registration}</div>
          <div className="max-w-44 truncate text-xs text-tertiary">{r.v.name} · {r.v.fuelType}</div>
        </div>
      ),
      sortValue: (r) => r.v.registration,
    },
    { key: 'state', header: 'Status', render: (r) => <VehicleStatusBadge live={r.live} compact />, sortValue: (r) => r.live?.state ?? '', hideOnMobile: true },
    {
      key: 'level',
      header: 'Nivo goriva',
      render: (r) => (
        <div className="w-36">
          <div className="mb-1 flex items-baseline justify-between text-xs">
            <b className={cn('font-semibold tabular-nums', r.pct <= LOW_PCT ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400')}>{fmtNum(r.pct, 0)}%</b>
            <span className="tabular-nums text-tertiary">{fmtNum(r.liters, 1)} / {r.v.tankCapacity} L</span>
          </div>
          <div className="relative h-2 overflow-hidden rounded-full bg-secondary">
            <div className={cn('h-full rounded-full', r.pct <= LOW_PCT ? 'bg-red-500' : 'bg-green-500')} style={{ width: `${Math.min(100, r.pct)}%` }} />
            <div className="absolute inset-y-0 w-px bg-slate-400" style={{ left: `${LOW_PCT}%` }} title={`Granica ${LOW_PCT}%`} />
          </div>
        </div>
      ),
      sortValue: (r) => r.pct,
    },
    {
      key: 'cons',
      header: 'Potrošnja',
      align: 'right',
      render: (r) => (
        <div className="text-right text-sm">
          <span className={cn('tabular-nums', r.consFromRoutes && r.cons > r.v.normative * 1.1 && 'font-semibold text-amber-600')}>{fmtNum(r.cons, 1)} L/100</span>
          <div className="text-xs text-tertiary">{r.consFromRoutes ? `normativ ${fmtNum(r.v.normative, 1)}` : 'po normativu'}</div>
        </div>
      ),
      sortValue: (r) => r.cons,
      hideOnMobile: true,
    },
    {
      key: 'range',
      header: 'Može još da pređe',
      align: 'right',
      render: (r) => (
        <div className="text-right">
          <b className="font-semibold tabular-nums text-primary">≈ {fmtNum(r.rangeKm, 0)} km</b>
          <div className="text-xs text-tertiary">{r.toReserveKm > 0 ? `do rezerve ${fmtNum(r.toReserveKm, 0)} km` : 'u rezervi'}</div>
        </div>
      ),
      sortValue: (r) => r.rangeKm,
    },
    {
      key: 'days',
      header: 'Dovoljno za',
      align: 'right',
      render: (r) =>
        r.daysLeft === null ? (
          <span className="text-xs text-tertiary">nema vožnji (14 d)</span>
        ) : (
          <div className="text-right">
            <b className="font-semibold tabular-nums text-primary">{fmtDays(r.daysLeft)}</b>
            <div className="text-xs text-tertiary">≈ {fmtNum(r.avgDailyKm!, 0)} km dnevno</div>
          </div>
        ),
      sortValue: (r) => r.daysLeft ?? 9999,
      hideOnMobile: true,
    },
    {
      key: 'refuel',
      header: 'Poslednje točenje',
      render: (r) => (r.lastRefuel ? <div className="text-sm"><div>{fmtDate(r.lastRefuel.at)}</div><div className="text-xs text-tertiary">+{fmtNum(r.lastRefuel.liters, 0)} L</div></div> : <span className="text-slate-300">—</span>),
      sortValue: (r) => r.lastRefuel?.at ?? '',
      hideOnMobile: true,
    },
    {
      key: 'status',
      header: 'Preporuka',
      render: (r) => (
        <div>
          <Badge tone={STATUS[r.status].tone} dot>{STATUS[r.status].label}</Badge>
          {r.status !== 'ok' && <div className="mt-0.5 text-xs whitespace-nowrap text-tertiary">do punog {fmtNum(r.toFullL, 0)} L · {fmtNum(r.toFullCost / 1000, 1)}k RSD</div>}
        </div>
      ),
      sortValue: (r) => ({ low: 0, soon: 1, ok: 2, nodata: 3 })[r.status],
    },
  ];

  const exportCols: ExportColumn<FuelRow>[] = [
    { key: 'reg', label: 'Vozilo', value: (r) => r.v.registration },
    { key: 'name', label: 'Model', value: (r) => r.v.name },
    { key: 'pct', label: 'Nivo (%)', value: (r) => Math.round(r.pct) },
    { key: 'l', label: 'Gorivo (L)', value: (r) => Math.round(r.liters * 10) / 10 },
    { key: 'tank', label: 'Rezervoar (L)', value: (r) => r.v.tankCapacity },
    { key: 'cons', label: 'Potrošnja (L/100 km)', value: (r) => Math.round(r.cons * 10) / 10 },
    { key: 'range', label: 'Domet (km)', value: (r) => Math.round(r.rangeKm) },
    { key: 'res', label: `Do ${LOW_PCT}% (km)`, value: (r) => Math.round(r.toReserveKm) },
    { key: 'days', label: 'Dovoljno za (dana)', value: (r) => (r.daysLeft === null ? '' : Math.round(r.daysLeft * 10) / 10) },
    { key: 'empty', label: 'Procena praznog rezervoara', value: (r) => (r.emptyAt ? fmtDate(new Date(r.emptyAt).toISOString()) : '') },
    { key: 'status', label: 'Preporuka', value: (r) => STATUS[r.status].label },
  ];

  const filterActive = sel.vehicles.length + sel.groups.length > 0;
  const open = all.find((r) => r.v.id === openId) ?? null;

  return (
    <PageContainer>
      <PageHeader
        icon={Fuel}
        title="Gorivo"
        subtitle={`Stanje goriva i procena dometa · ${withData.length} vozila sa senzorom goriva${filterActive ? ' (izbor)' : ''}`}
        actions={<ExportMenu label="Izvezi izveštaj" onExport={async (fmt) => { await exportRows(rows, exportCols, fmt, { title: 'Stanje goriva', subtitle: `${fmtDateTime(new Date().toISOString())} · ${rows.length} vozila`, filename: 'stanje-goriva' }); }} />}
      />

      <Card className="mb-5">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <div>
            <div className="mb-1.5 text-sm font-medium text-secondary">Vozila</div>
            <MultiSelect options={vehicleOpts} value={sel.vehicles} onChange={(vehicles) => setSel({ ...sel, vehicles })} placeholder="Sva vozila – pretraži registraciju…" />
          </div>
          <div>
            <div className="mb-1.5 text-sm font-medium text-secondary">Grupe</div>
            <MultiSelect options={groupOpts} value={sel.groups} onChange={(groups) => setSel({ ...sel, groups })} placeholder="Sve grupe – pretraži…" />
          </div>
          <div className="flex items-center gap-2">
            <Segmented value={sel.view} onChange={(view) => setSel({ ...sel, view })} options={[{ id: 'all', label: 'Sva' }, { id: 'soon', label: 'Za točenje' }, { id: 'low', label: `Ispod ${LOW_PCT}%` }]} />
            {filterActive && <Button variant="ghost" size="sm" icon={X} onClick={() => setSel({ ...sel, vehicles: [], groups: [] })}>Poništi</Button>}
          </div>
        </div>
      </Card>

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Droplet} tone="blue" label="Gorivo u rezervoarima" value={`${fmtNum(totalL, 0)} L`} hint={`${totalTank ? fmtNum((totalL / totalTank) * 100, 0) : 0}% ukupnog kapaciteta (${fmtNum(totalTank, 0)} L)`} />
        <StatCard icon={AlertTriangle} tone="red" label={`Ispod ${LOW_PCT}%`} value={low.length} hint={low.length ? low.map((r) => r.v.registration).join(', ') : 'Sva vozila imaju dovoljno goriva'} onClick={() => setSel({ ...sel, view: sel.view === 'low' ? 'all' : 'low' })} active={sel.view === 'low'} />
        <StatCard icon={CalendarClock} tone="amber" label="Točenje u naredna 2 dana" value={soon.length} hint={soon.length ? soon.map((r) => r.v.registration).join(', ') : 'Prema prosečnoj dnevnoj kilometraži'} onClick={() => setSel({ ...sel, view: sel.view === 'soon' ? 'all' : 'soon' })} active={sel.view === 'soon'} />
        <StatCard icon={Gauge} tone="green" label="Prosečan domet" value={`${fmtNum(avgRange, 0)} km`} hint={`Dopuna do punog ≈ ${fmtNum(toFull / 1000, 0)}k RSD (${fmtNum(price, 0)} RSD/L)`} />
      </div>

      <Card className="mb-5">
        <CardHeader title="Nivo goriva po vozilu" subtitle={`Zeleno – više od ${LOW_PCT}% rezervoara · crveno – ${LOW_PCT}% ili manje · klik na stubić otvara detalje`} icon={Fuel} />
        {chartData.length ? (
          <div style={{ height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 8 }} onClick={(e) => { const id = (e as { activePayload?: { payload: { id: string } }[] })?.activePayload?.[0]?.payload.id; if (id) setOpenId(id); }}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                <XAxis dataKey="reg" tick={{ fontSize: 11, fill: axis }} interval={0} angle={chartData.length > 12 ? -40 : 0} textAnchor={chartData.length > 12 ? 'end' : 'middle'} height={chartData.length > 12 ? 60 : 30} />
                <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: axis }} />
                <Tooltip
                  cursor={{ fill: theme === 'dark' ? '#1e293b' : '#f1f5f9' }}
                  formatter={(v: number, _n, p) => [`${v}% · ${p.payload.liters} L · domet ≈ ${p.payload.range} km`, 'Gorivo']}
                />
                <ReferenceLine y={LOW_PCT} stroke="#ef4444" strokeDasharray="4 4" label={{ value: `${LOW_PCT}%`, position: 'right', fill: '#ef4444', fontSize: 11 }} />
                <Bar dataKey="pct" radius={[4, 4, 0, 0]} maxBarSize={44} className="cursor-pointer">
                  {chartData.map((d) => <Cell key={d.id} fill={d.pct <= LOW_PCT ? '#ef4444' : '#22c55e'} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="py-10 text-center text-sm text-tertiary">Nema izabranih vozila sa podacima o gorivu.</div>
        )}
      </Card>

      <Card padded={false}>
        <div className="p-4 pb-0">
          <CardHeader title="Stanje i predikcija" subtitle="Domet = gorivo u rezervoaru ÷ stvarna potrošnja u poslednjih 30 dana · trajanje prema prosečnoj dnevnoj kilometraži u poslednjih 14 dana" icon={RouteIcon} />
        </div>
        <DataTable rows={rows} columns={cols} rowKey={(r) => r.v.id} onRowClick={(r) => setOpenId(r.v.id)} searchText={(r) => `${r.v.registration} ${r.v.name}`} initialSort={{ key: 'level', dir: 'asc' }} dense pageSize={20} empty={<div className="py-8 text-center text-sm text-tertiary">Nema vozila za izabrani prikaz.</div>} />
        {noData.length > 0 && (
          <div className="border-t border-secondary px-4 py-3 text-xs text-tertiary">
            Bez podataka o gorivu ({noData.length}): {noData.map((r) => r.v.registration).join(', ')} – GPS uređaj nema senzor goriva ili trenutno nema signal.
          </div>
        )}
      </Card>

      <FuelDetailDrawer row={open} onClose={() => setOpenId(null)} onVehicle={(id) => nav(`/garage/vehicles/${id}`)} />
    </PageContainer>
  );
}

function fmtDays(d: number) {
  if (d < 1) return `${fmtNum(d * 24, 0)} h`;
  if (d < 10) return `${fmtNum(d, 1)} dana`;
  return `${fmtNum(d, 0)} dana`;
}

/** Fuel level over the last 7 days (from trips and fuel events) and the projected drop to empty. */
function FuelDetailDrawer({ row, onClose, onVehicle }: { row: FuelRow | null; onClose: () => void; onVehicle: (id: string) => void }) {
  const routes = useAllEnrichedRoutes();
  const fuelEvents = useScopedFuelEvents();
  const theme = useSession((s) => s.theme);
  const data = useMemo(() => {
    if (!row) return [];
    const v = row.v;
    const tank = v.tankCapacity || 1;
    const since = Date.now() - 7 * DAY;
    const pts: { t: number; level?: number; forecast?: number }[] = [];
    for (const r of routes) {
      if (r.vehicleId !== v.id || new Date(r.start).getTime() < since) continue;
      pts.push({ t: new Date(r.start).getTime(), level: (r.fuelStart / tank) * 100 });
      pts.push({ t: new Date(r.end).getTime(), level: (r.fuelEnd / tank) * 100 });
    }
    for (const e of fuelEvents) {
      if (e.vehicleId !== v.id || e.classification !== 'refueling' || new Date(e.timestamp).getTime() < since) continue;
      const t = new Date(e.timestamp).getTime();
      pts.push({ t: t - 1, level: (e.previousLevel / tank) * 100 }, { t, level: (e.newLevel / tank) * 100 });
    }
    const now = Date.now();
    pts.push({ t: now, level: row.pct, forecast: row.pct });
    if (row.daysToReserve !== null && row.daysToReserve > 0) pts.push({ t: now + row.daysToReserve * DAY, forecast: LOW_PCT });
    if (row.daysLeft !== null) pts.push({ t: now + Math.min(row.daysLeft, 14) * DAY, forecast: row.daysLeft > 14 ? row.pct * (1 - 14 / row.daysLeft) : 0 });
    return pts.sort((a, b) => a.t - b.t).map((p) => ({ ...p, level: p.level !== undefined ? Math.round(p.level) : undefined, forecast: p.forecast !== undefined ? Math.round(p.forecast) : undefined }));
  }, [row, routes, fuelEvents]);
  if (!row) return null;
  const v = row.v;
  const grid = theme === 'dark' ? '#334155' : '#e2e8f0';
  const axis = theme === 'dark' ? '#94a3b8' : '#64748b';
  const refuels = fuelEvents.filter((e) => e.vehicleId === v.id && e.classification === 'refueling').sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 5);
  return (
    <Drawer
      open
      onClose={onClose}
      title={`${v.registration} – gorivo`}
      subtitle={`${v.name} · rezervoar ${v.tankCapacity} L · ${v.fuelType}`}
      width="lg"
      footer={<Button variant="outline" onClick={() => onVehicle(v.id)}>Otvori vozilo</Button>}
    >
      <div className="space-y-6 p-5">
        <div className="flex items-center gap-4">
          <div className={cn('flex h-16 w-16 flex-col items-center justify-center rounded-2xl text-white', row.pct <= LOW_PCT ? 'bg-red-500' : 'bg-green-500')}>
            <span className="text-lg font-bold leading-none">{fmtNum(row.pct, 0)}%</span>
            <span className="text-[11px] opacity-90">{fmtNum(row.liters, 0)} L</span>
          </div>
          <div className="min-w-0 flex-1">
            <Badge tone={STATUS[row.status].tone} dot>{STATUS[row.status].label}</Badge>
            <div className="mt-1 text-sm text-secondary">
              Može još da pređe <b>≈ {fmtNum(row.rangeKm, 0)} km</b>
              {row.daysLeft !== null && <> · dovoljno za <b>{fmtDays(row.daysLeft)}</b></>}
            </div>
            {row.live && <div className="text-xs text-tertiary">Poslednji podatak {fmtRelative(row.live.lastUpdate || Date.now())}</div>}
          </div>
        </div>

        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Nivo goriva – poslednjih 7 dana i predikcija</div>
          <div style={{ height: 220 }}>
            <ResponsiveContainer>
              <ComposedChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} />
                <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={(t) => new Date(t).toLocaleDateString('sr-Latn', { day: '2-digit', month: '2-digit' })} tick={{ fontSize: 11, fill: axis }} />
                <YAxis domain={[0, 100]} tickFormatter={(x) => `${x}%`} tick={{ fontSize: 11, fill: axis }} />
                <Tooltip labelFormatter={(t) => fmtDateTime(new Date(Number(t)).toISOString())} formatter={(x: number, n) => [`${x}%`, n === 'forecast' ? 'Predikcija' : 'Nivo']} />
                <ReferenceLine y={LOW_PCT} stroke="#ef4444" strokeDasharray="4 4" />
                <ReferenceLine x={Date.now()} stroke={axis} strokeDasharray="2 3" label={{ value: 'sada', position: 'top', fill: axis, fontSize: 10 }} />
                <Line dataKey="level" stroke="#22c55e" strokeWidth={2} dot={false} connectNulls type="linear" isAnimationActive={false} />
                <Line dataKey="forecast" stroke="#f59e0b" strokeWidth={2} strokeDasharray="6 4" dot={{ r: 3 }} connectNulls type="linear" isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex gap-4 text-xs text-tertiary">
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-green-500" />nivo goriva</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 border-t-2 border-dashed border-amber-500" />predikcija</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 border-t-2 border-dashed border-red-500" />granica {LOW_PCT}%</span>
          </div>
        </div>

        <KeyValue
          items={[
            { label: 'Stvarna potrošnja (30 d)', value: row.consFromRoutes ? `${fmtNum(row.cons, 1)} L/100 km` : 'nema dovoljno vožnji' },
            { label: 'Normativ', value: `${fmtNum(v.normative, 1)} L/100 km` },
            { label: 'Prosečno dnevno (14 d)', value: row.avgDailyKm ? `${fmtNum(row.avgDailyKm, 0)} km` : '—' },
            { label: `Do ${LOW_PCT}% (rezerva)`, value: row.toReserveKm > 0 ? `${fmtNum(row.toReserveKm, 0)} km${row.daysToReserve !== null ? ` · ${fmtDays(row.daysToReserve)}` : ''}` : 'već u rezervi' },
            { label: 'Procena praznog rezervoara', value: row.emptyAt ? fmtDate(new Date(row.emptyAt).toISOString()) : '—' },
            { label: 'Dopuna do punog', value: `${fmtNum(row.toFullL, 0)} L ≈ ${fmtNum(row.toFullCost, 0)} RSD` },
          ]}
        />

        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Poslednja točenja</div>
          {refuels.length ? (
            <ul className="space-y-2">
              {refuels.map((e) => (
                <li key={e.id} className="flex items-start gap-2 text-sm">
                  <MapPin size={14} className="mt-0.5 shrink-0 text-tertiary" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-primary">{e.address}</div>
                    <div className="text-xs text-tertiary">{fmtDateTime(e.timestamp)}</div>
                  </div>
                  <b className="font-semibold tabular-nums text-green-700 dark:text-green-400">+{fmtNum(e.difference, 0)} L</b>
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-sm text-tertiary">Nema zabeleženih točenja.</div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
