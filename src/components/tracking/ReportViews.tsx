import { useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { endOfDay, parseISO, startOfDay } from 'date-fns';
import { Fuel, MapPin, Route as RouteIcon, Search, Siren, TrendingDown, TrendingUp } from 'lucide-react';
import { Badge, Button, DataTable, DateRangePicker, EmptyState, Field, Input, Select, cn, type Column } from '@/components/ui';
import { useLookups, useScope, useScopedEvents, useScopedFuelEvents, useScopedRoutes } from '@/hooks/useScope';
import { useUi } from '@/store/ui';
import { useDb } from '@/store/db';
import { filterRoutes } from '@/lib/routeFilter';
import { ActiveFilterChips, AdvancedFilterPanel, ExportMenu, FilterButton, RouteTable, useRouteExport } from './RouteTable';
import { EVENT_META, EVENT_TYPES, SEVERITY_LABELS, SEVERITY_TONE } from '@/lib/labels';
import { fmtDate, fmtDateTime, fmtKm, fmtL, fmtNum, fmtSigned, matches } from '@/lib/format';
import { exportRows } from '@/lib/export';
import { toast } from '@/store/toast';
import { GAZETTEER, ROUTES_BY_ID, ROUTE_POINTS } from '@/lib/seed';
import { haversine } from '@/lib/geo';
import type { DrivingEvent, FuelEvent, GazetteerEntry } from '@/types';

export function useReportVehicleIds() {
  const scope = useScope();
  const selected = useUi((s) => s.selectedVehicleIds);
  return useMemo(() => new Set(selected.length ? selected.filter((id) => scope.vehicleIds.has(id)) : Array.from(scope.vehicleIds)), [selected, scope.vehicleIds]);
}

export function useFilteredRoutes() {
  const routes = useScopedRoutes();
  const f = useUi((s) => s.filters);
  const ids = useReportVehicleIds();
  const lk = useLookups();
  const geofences = useDb((s) => s.db.geofences);
  return useMemo(() => filterRoutes(routes, f, { vehicleIds: ids, geofences, empName: lk.empName, reg: lk.reg }), [routes, f, ids, geofences, lk]);
}

function SummaryStrip({ items }: { items: { label: string; value: string }[] }) {
  return (
    <div className="grid grid-cols-4 gap-px overflow-hidden rounded-xl border border-slate-200/80 bg-slate-200/80 dark:border-slate-800 dark:bg-slate-800">
      {items.map((i) => (
        <div key={i.label} className="bg-white px-2.5 py-2 dark:bg-slate-900">
          <div className="truncate text-xs font-medium uppercase tracking-wide text-slate-400">{i.label}</div>
          <div className="truncate text-sm font-semibold text-primary">{i.value}</div>
        </div>
      ))}
    </div>
  );
}

export function RoutesView({ compact }: { compact?: boolean }) {
  const f = useUi((s) => s.filters);
  const setF = useUi((s) => s.setFilters);
  const routes = useFilteredRoutes();
  const [adv, setAdv] = useState(false);
  const doExport = useRouteExport();
  const totals = useMemo(
    () => ({ km: routes.reduce((s, r) => s + r.distanceKm, 0), fuel: routes.reduce((s, r) => s + r.fuelUsed, 0), ev: routes.reduce((s, r) => s + r.eventCount, 0) }),
    [routes],
  );
  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <DateRangePicker from={f.dateFrom} to={f.dateTo} onChange={(a, b) => setF({ dateFrom: a, dateTo: b })} />
        <div className={cn('flex items-center gap-2', compact ? 'w-full' : 'ml-auto')}>
          <div className="min-w-0 flex-1">
            <Input icon={Search} inputSize="sm" placeholder="Vozilo, vozač, adresa…" value={f.search} onChange={(e) => setF({ search: e.target.value })} />
          </div>
          <FilterButton onClick={() => setAdv(true)} />
          <ExportMenu onExport={(fmt) => doExport(routes, fmt, `Period: ${fmtDate(f.dateFrom)} – ${fmtDate(f.dateTo)} · ${routes.length} vožnji`)} />
        </div>
      </div>
      <ActiveFilterChips />
      <SummaryStrip
        items={[
          { label: 'Vožnji', value: String(routes.length) },
          { label: 'Pređeno', value: fmtKm(totals.km, 0) },
          { label: 'Gorivo', value: fmtL(totals.fuel, 0) },
          { label: 'Događaji', value: String(totals.ev) },
        ]}
      />
      {routes.length === 0 ? (
        <div className="flex-1 rounded-xl border border-dashed border-primary">
          <EmptyState
            icon={RouteIcon}
            title="Nema vožnji za izabrani period"
            description="Promenite period ili filtere. Podrazumevani period je današnji dan."
            action={
              <Button size="sm" variant="outline" onClick={() => setF({ dateFrom: fmtIso(-6), dateTo: fmtIso(0) })}>
                Prikaži poslednjih 7 dana
              </Button>
            }
          />
        </div>
      ) : (
        <RouteTable routes={routes} compact={compact} />
      )}
      <AdvancedFilterPanel open={adv} onClose={() => setAdv(false)} routesCount={routes.length} />
    </div>
  );
}

const fmtIso = (d: number) => {
  const x = new Date();
  x.setDate(x.getDate() + d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

export function EventFilter({ value, onChange, counts }: { value: string[]; onChange: (v: string[]) => void; counts?: Record<string, number> }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {EVENT_TYPES.map((t) => {
        const m = EVENT_META[t];
        const on = value.includes(t);
        return (
          <button
            key={t}
            onClick={() => onChange(on ? value.filter((x) => x !== t) : [...value, t])}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium ring-1 ring-inset transition',
              on ? 'bg-white text-slate-800 ring-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-600' : 'bg-slate-50 text-slate-400 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800',
            )}
          >
            <span className="flex h-3.5 w-3.5 items-center justify-center rounded-sm" style={{ background: on ? m.color : '#cbd5e1' }}>
              <m.icon size={9} color="white" />
            </span>
            {m.label}
            {counts && <span className="opacity-60">{counts[t] ?? 0}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function EventsView({ compact }: { compact?: boolean }) {
  const f = useUi((s) => s.filters);
  const setF = useUi((s) => s.setFilters);
  const mapEventTypes = useUi((s) => s.mapEventTypes);
  const setUi = useUi((s) => s.set);
  const selectRoute = useUi((s) => s.selectRoute);
  const highlightEventId = useUi((s) => s.highlightEventId);
  const ids = useReportVehicleIds();
  const all = useScopedEvents();
  const lk = useLookups();
  const inRange = useMemo(() => {
    const from = startOfDay(parseISO(f.dateFrom)).getTime();
    const to = endOfDay(parseISO(f.dateTo)).getTime();
    return all.filter((e) => ids.has(e.vehicleId) && new Date(e.timestamp).getTime() >= from && new Date(e.timestamp).getTime() <= to);
  }, [all, ids, f.dateFrom, f.dateTo]);
  const counts = useMemo(() => inRange.reduce<Record<string, number>>((a, e) => ((a[e.type] = (a[e.type] ?? 0) + 1), a), {}), [inRange]);
  const rows = inRange.filter((e) => mapEventTypes.includes(e.type));
  const cols: Column<DrivingEvent>[] = [
    {
      key: 'type',
      header: 'Događaj',
      render: (e) => {
        const m = EVENT_META[e.type];
        return (
          <span className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md text-white" style={{ background: m.color }}>
              <m.icon size={13} />
            </span>
            <span className="font-medium">{m.label}</span>
          </span>
        );
      },
      sortValue: (e) => e.type,
    },
    { key: 'vehicle', header: 'Vozilo', render: (e) => <b className="font-semibold">{lk.reg(e.vehicleId)}</b>, sortValue: (e) => lk.reg(e.vehicleId) },
    { key: 'time', header: 'Vreme', render: (e) => fmtDateTime(e.timestamp), sortValue: (e) => e.timestamp },
    ...(compact
      ? []
      : ([
          { key: 'driver', header: 'Vozač', render: (e) => lk.empName(e.driverId), sortValue: (e) => lk.empName(e.driverId) },
          { key: 'desc', header: 'Opis', render: (e) => <span className="block max-w-[360px] truncate" title={e.description}>{e.description}</span> },
          { key: 'pos', header: 'GPS', render: (e) => <span className="font-mono text-xs text-slate-500">{e.lat.toFixed(4)}, {e.lng.toFixed(4)}</span>, hideOnMobile: true },
        ] as Column<DrivingEvent>[])),
    { key: 'sev', header: 'Ozbiljnost', render: (e) => <Badge tone={SEVERITY_TONE[e.severity]}>{SEVERITY_LABELS[e.severity]}</Badge>, sortValue: (e) => ({ low: 0, medium: 1, high: 2 })[e.severity] },
  ];
  const doExport = async (fmt: 'pdf' | 'xlsx' | 'csv') => {
    const name = await exportRows(
      rows,
      [
        { key: 't', label: 'Vreme', value: (e) => fmtDateTime(e.timestamp) },
        { key: 'v', label: 'Vozilo', value: (e) => lk.reg(e.vehicleId) },
        { key: 'd', label: 'Vozač', value: (e) => lk.empName(e.driverId) },
        { key: 'type', label: 'Tip', value: (e) => EVENT_META[e.type].label },
        { key: 'sev', label: 'Ozbiljnost', value: (e) => SEVERITY_LABELS[e.severity] },
        { key: 'val', label: 'Vrednost', value: (e) => (e.unit ? `${e.value} ${e.unit}` : '') },
        { key: 'thr', label: 'Prag', value: (e) => (e.threshold ? `${e.threshold} ${e.unit}` : '') },
        { key: 'desc', label: 'Opis', value: (e) => e.description },
        { key: 'gps', label: 'GPS', value: (e) => `${e.lat.toFixed(5)}, ${e.lng.toFixed(5)}` },
      ],
      fmt,
      { title: 'Izveštaj o događajima u vožnji', subtitle: `Period: ${fmtDate(f.dateFrom)} – ${fmtDate(f.dateTo)} · ${rows.length} događaja`, filename: 'dogadjaji' },
    );
    toast.success('Izveštaj je preuzet', name);
  };
  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <DateRangePicker from={f.dateFrom} to={f.dateTo} onChange={(a, b) => setF({ dateFrom: a, dateTo: b })} />
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setUi({ mapEventTypes: mapEventTypes.length === EVENT_TYPES.length ? [] : EVENT_TYPES })}>
            {mapEventTypes.length === EVENT_TYPES.length ? 'Isključi sve' : 'Uključi sve'}
          </Button>
          <ExportMenu onExport={doExport} />
        </div>
      </div>
      <EventFilter value={mapEventTypes} onChange={(v) => setUi({ mapEventTypes: v as typeof mapEventTypes })} counts={counts} />
      <DataTable
        rows={rows}
        columns={cols}
        rowKey={(e) => e.id}
        dense
        hideSearch
        pageSize={compact ? 12 : 15}
        initialSort={{ key: 'time', dir: 'desc' }}
        selectedKey={highlightEventId}
        onRowClick={(e) => {
          selectRoute(e.routeId);
          const pts = ROUTE_POINTS[e.routeId];
          setUi({ highlightEventId: e.id, cursor: pts?.[e.pointIndex]?.[0] ?? 0 });
        }}
        className="min-h-0 flex-1"
        empty={<EmptyState icon={Siren} title="Nema događaja" description="Za izabrana vozila i period nema događaja izabranih kategorija." />}
      />
    </div>
  );
}

const FUEL_CLASS: Record<FuelEvent['classification'], { label: string; tone: 'green' | 'red' | 'blue' | 'slate' }> = {
  refueling: { label: 'Sipanje', tone: 'green' },
  fuel_loss: { label: 'Istakanje', tone: 'red' },
  increase: { label: 'Povećanje', tone: 'blue' },
  consumption: { label: 'Potrošnja', tone: 'slate' },
};

export function FuelView({ compact }: { compact?: boolean }) {
  const f = useUi((s) => s.filters);
  const setF = useUi((s) => s.setFilters);
  const setUi = useUi((s) => s.set);
  const highlight = useUi((s) => s.highlightPoint);
  const ids = useReportVehicleIds();
  const all = useScopedFuelEvents();
  const routes = useScopedRoutes();
  const lk = useLookups();
  const [cls, setCls] = useState<'' | FuelEvent['classification'] | 'receipt'>('');
  const checks = useChecks();
  const receiptOf = useMemo(() => new Map(checks.fuel.filter((c) => c.fuelEvent).map((c) => [c.fuelEvent!.id, c])), [checks]);
  const [chartVehicle, setChartVehicle] = useState('');
  const from = startOfDay(parseISO(f.dateFrom)).getTime();
  const to = endOfDay(parseISO(f.dateTo)).getTime();
  const rows = all.filter((e) => ids.has(e.vehicleId) && (!cls || (cls === 'receipt' ? receiptOf.get(e.id)?.status === 'mismatch' : e.classification === cls)) && new Date(e.timestamp).getTime() >= from && new Date(e.timestamp).getTime() <= to);
  const vehicleOptions = Array.from(ids).map((id) => lk.vehicles.get(id)!).filter(Boolean).sort((a, b) => a.registration.localeCompare(b.registration));
  const cv = chartVehicle && ids.has(chartVehicle) ? chartVehicle : rows[0]?.vehicleId ?? vehicleOptions[0]?.id ?? '';
  const chart = useMemo(() => {
    const rs = routes.filter((r) => r.vehicleId === cv && new Date(r.start).getTime() >= from && new Date(r.start).getTime() <= to).sort((a, b) => a.start.localeCompare(b.start));
    const out: { t: number; fuel: number }[] = [];
    for (const r of rs) {
      const st = new Date(r.start).getTime();
      const pts = ROUTE_POINTS[r.id] ?? [];
      const step = Math.max(1, Math.floor(pts.length / 12));
      pts.forEach((p, i) => {
        if (i % step === 0 || i === pts.length - 1) out.push({ t: st + p[0] * 1000, fuel: p[5] });
      });
    }
    return out;
  }, [routes, cv, from, to]);
  const cvEvents = all.filter((e) => e.vehicleId === cv && new Date(e.timestamp).getTime() >= from && new Date(e.timestamp).getTime() <= to);
  const totalRefuel = rows.filter((r) => r.difference > 0).reduce((s, r) => s + r.difference, 0);
  const totalLoss = rows.filter((r) => r.difference < 0).reduce((s, r) => s + r.difference, 0);
  const consumed = routes.filter((r) => ids.has(r.vehicleId) && new Date(r.start).getTime() >= from && new Date(r.start).getTime() <= to).reduce((s, r) => s + r.fuelUsed, 0);
  const cols: Column<FuelEvent>[] = [
    { key: 'v', header: 'Vozilo', render: (e) => <b className="font-semibold">{lk.reg(e.vehicleId)}</b>, sortValue: (e) => lk.reg(e.vehicleId) },
    { key: 't', header: 'Datum i vreme', render: (e) => fmtDateTime(e.timestamp), sortValue: (e) => e.timestamp },
    ...(compact ? [] : ([{ key: 'loc', header: 'Lokacija', render: (e) => <span className="block max-w-[240px] truncate">{e.address}</span> }] as Column<FuelEvent>[])),
    { key: 'prev', header: 'Pre', render: (e) => fmtL(e.previousLevel), sortValue: (e) => e.previousLevel, align: 'right', hideOnMobile: compact },
    { key: 'new', header: 'Posle', render: (e) => fmtL(e.newLevel), sortValue: (e) => e.newLevel, align: 'right', hideOnMobile: compact },
    { key: 'diff', header: 'Razlika', render: (e) => <span className={cn('font-semibold', e.difference > 0 ? 'text-emerald-600' : 'text-red-600')}>{fmtSigned(e.difference)} L</span>, sortValue: (e) => e.difference, align: 'right' },
    { key: 'cls', header: 'Klasifikacija', render: (e) => <Badge tone={FUEL_CLASS[e.classification].tone}>{FUEL_CLASS[e.classification].label}</Badge>, sortValue: (e) => e.classification },
    {
      key: 'rcpt',
      header: 'Po računu',
      render: (e) => {
        const c = receiptOf.get(e.id);
        if (!c) return <span className="text-quaternary">{e.difference > 0 ? 'nema računa' : '—'}</span>;
        return c.status === 'mismatch'
          ? <span className="inline-flex items-center gap-1.5 font-semibold text-warning-primary" title={`Račun ${c.tx.receiptNo} · ${c.tx.station}`}>{fmtL(c.tx.liters)} <Badge tone="amber">{fmtSigned(c.diff ?? 0)} L</Badge></span>
          : <span title={`Račun ${c.tx.receiptNo} · ${c.tx.station}`}>{fmtL(c.tx.liters)} <span className="text-success-primary">✓</span></span>;
      },
      sortValue: (e) => receiptOf.get(e.id)?.diff ?? null,
      align: 'right',
      hideOnMobile: compact,
    },
  ];
  const doExport = async (fmt: 'pdf' | 'xlsx' | 'csv') => {
    const name = await exportRows(
      rows,
      [
        { key: 'v', label: 'Vozilo', value: (e) => lk.reg(e.vehicleId) },
        { key: 't', label: 'Datum i vreme', value: (e) => fmtDateTime(e.timestamp) },
        { key: 'a', label: 'Lokacija', value: (e) => e.address },
        { key: 'p', label: 'Prethodni nivo (L)', value: (e) => fmtNum(e.previousLevel, 1) },
        { key: 'n', label: 'Novi nivo (L)', value: (e) => fmtNum(e.newLevel, 1) },
        { key: 'd', label: 'Razlika (L)', value: (e) => fmtSigned(e.difference) },
        { key: 'c', label: 'Klasifikacija', value: (e) => FUEL_CLASS[e.classification].label },
        { key: 'r', label: 'Po računu (L)', value: (e) => (receiptOf.get(e.id) ? fmtNum(receiptOf.get(e.id)!.tx.liters, 1) : '') },
        { key: 'rd', label: 'Odstupanje (L)', value: (e) => (receiptOf.get(e.id)?.diff != null ? fmtSigned(receiptOf.get(e.id)!.diff!) : '') },
      ],
      fmt,
      { title: 'Izveštaj o točenju i promenama goriva', subtitle: `Period: ${fmtDate(f.dateFrom)} – ${fmtDate(f.dateTo)}`, filename: 'gorivo' },
    );
    toast.success('Izveštaj je preuzet', name);
  };
  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <DateRangePicker from={f.dateFrom} to={f.dateTo} onChange={(a, b) => setF({ dateFrom: a, dateTo: b })} />
        <div className="ml-auto flex gap-2">
          <Select inputSize="sm" value={cls} onChange={(e) => setCls(e.target.value as typeof cls)} className="w-40!">
            <option value="">Sve promene</option>
            <option value="refueling">Sipanja</option>
            <option value="fuel_loss">Istakanja</option>
            <option value="receipt">Odstupanje od računa</option>
          </Select>
          <ExportMenu onExport={doExport} />
        </div>
      </div>
      <SummaryStrip
        items={[
          { label: 'Točenja', value: String(rows.filter((r) => r.difference > 0).length) },
          { label: 'Natočeno', value: fmtL(totalRefuel, 0) },
          { label: 'Istočeno', value: fmtL(totalLoss, 1) },
          { label: 'Odstupanja od računa', value: String(all.filter((e) => ids.has(e.vehicleId) && new Date(e.timestamp).getTime() >= from && new Date(e.timestamp).getTime() <= to && receiptOf.get(e.id)?.status === 'mismatch').length) },
          { label: 'Potrošeno', value: fmtL(consumed, 0) },
        ]}
      />
      <div className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-secondary">
            <Fuel size={14} className="text-emerald-500" /> Nivo goriva kroz vreme
          </div>
          <Select inputSize="sm" value={cv} onChange={(e) => setChartVehicle(e.target.value)} className="w-36!">
            {vehicleOptions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.registration}
              </option>
            ))}
          </Select>
        </div>
        <div className="h-[130px]">
          {chart.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
                <defs>
                  <linearGradient id="fuelg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="1" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.18} vertical={false} />
                <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={(t) => fmtDate(t).slice(0, 5)} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} minTickGap={30} />
                <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip labelFormatter={(t) => fmtDateTime(Number(t))} formatter={(v: number) => [`${fmtNum(v, 1)} L`, 'Gorivo']} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Area dataKey="fuel" type="monotone" stroke="#10b981" strokeWidth={2} fill="url(#fuelg)" isAnimationActive={false} />
                {cvEvents.map((e) => (
                  <ReferenceDot key={e.id} x={new Date(e.timestamp).getTime()} y={e.newLevel} r={4.5} fill={e.difference > 0 ? '#10b981' : '#ef4444'} stroke="white" strokeWidth={1.5} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">Nema vožnji za izabrano vozilo u periodu</div>
          )}
        </div>
      </div>
      <DataTable
        rows={rows}
        columns={cols}
        rowKey={(e) => e.id}
        dense
        hideSearch
        pageSize={compact ? 8 : 12}
        initialSort={{ key: 't', dir: 'desc' }}
        selectedKey={highlight?.label?.startsWith('fe:') ? highlight.label.slice(3) : null}
        onRowClick={(e) => {
          setChartVehicle(e.vehicleId);
          setUi({ highlightPoint: { lat: e.lat, lng: e.lng, label: `${lk.reg(e.vehicleId)} · ${fmtSigned(e.difference)} L` }, selectedRouteId: null });
        }}
        className="min-h-0 flex-1"
        empty={<EmptyState icon={Fuel} title="Nema promena goriva" description="U izabranom periodu nema točenja ni sumnjivih padova nivoa goriva." />}
      />
    </div>
  );
}

interface AddressHit {
  routeId: string;
  vehicleId: string;
  time: number;
  distance: number;
  speed: number;
}

export function AddressSearchView({ compact }: { compact?: boolean }) {
  const f = useUi((s) => s.filters);
  const setF = useUi((s) => s.setFilters);
  const setUi = useUi((s) => s.set);
  const selectRoute = useUi((s) => s.selectRoute);
  const selectedRouteId = useUi((s) => s.selectedRouteId);
  const ids = useReportVehicleIds();
  const routes = useScopedRoutes();
  const lk = useLookups();
  const [q, setQ] = useState('');
  const [target, setTarget] = useState<GazetteerEntry | null>(null);
  const [radius, setRadius] = useState(0.5);
  const [focus, setFocus] = useState(false);
  const suggestions = useMemo(() => (q.trim().length < 2 ? [] : GAZETTEER.filter((g) => matches(q, g.label)).slice(0, 8)), [q]);
  const hits = useMemo<AddressHit[]>(() => {
    if (!target) return [];
    const from = startOfDay(parseISO(f.dateFrom)).getTime();
    const to = endOfDay(parseISO(f.dateTo)).getTime();
    const out: AddressHit[] = [];
    for (const r of routes) {
      if (!ids.has(r.vehicleId)) continue;
      const st = new Date(r.start).getTime();
      if (st < from || st > to) continue;
      const pts = ROUTE_POINTS[r.id] ?? [];
      let best = Infinity;
      let bi = -1;
      for (let i = 0; i < pts.length; i++) {
        const d = haversine([pts[i][1], pts[i][2]], [target.lat, target.lng]);
        if (d < best) {
          best = d;
          bi = i;
        }
      }
      if (best <= radius && bi >= 0) out.push({ routeId: r.id, vehicleId: r.vehicleId, time: st + pts[bi][0] * 1000, distance: best, speed: pts[bi][3] });
    }
    return out.sort((a, b) => b.time - a.time);
  }, [target, radius, routes, ids, f.dateFrom, f.dateTo]);
  const choose = (g: GazetteerEntry) => {
    setTarget(g);
    setQ(g.label);
    setFocus(false);
    setUi({ highlightPoint: { lat: g.lat, lng: g.lng, label: g.label, radiusKm: radius }, highlightRouteIds: [], selectedRouteId: null });
  };
  const run = () => {
    if (suggestions[0]) choose(suggestions[0]);
    else if (!target) toast.warning('Lokacija nije pronađena', 'Probajte npr. „Subotica, Segedinski put” ili „Novi Sad”.');
  };
  const cols: Column<AddressHit>[] = [
    { key: 'v', header: 'Vozilo', render: (h) => <b className="font-semibold">{lk.reg(h.vehicleId)}</b>, sortValue: (h) => lk.reg(h.vehicleId) },
    { key: 't', header: 'Prolazak', render: (h) => fmtDateTime(h.time), sortValue: (h) => h.time },
    { key: 'd', header: 'Udaljenost', render: (h) => `${fmtNum(h.distance * 1000, 0)} m`, sortValue: (h) => h.distance, align: 'right' },
    { key: 's', header: 'Brzina', render: (h) => `${h.speed} km/h`, sortValue: (h) => h.speed, align: 'right' },
    ...(compact
      ? []
      : ([
          { key: 'drv', header: 'Vozač', render: (h) => lk.empName(ROUTES_BY_ID.get(h.routeId)?.driverId) },
          { key: 'r', header: 'Ruta', render: (h) => { const r = ROUTES_BY_ID.get(h.routeId)!; return <span className="block max-w-[280px] truncate">{r.startAddress} → {r.endAddress}</span>; } },
        ] as Column<AddressHit>[])),
  ];
  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/30">
        <div className="relative">
          <Input
            icon={MapPin}
            placeholder="Grad, ulica ili adresa – npr. Subotica, Segedinski put"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setFocus(true);
            }}
            onFocus={() => setFocus(true)}
            onKeyDown={(e) => e.key === 'Enter' && run()}
          />
          {focus && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-20 mt-1 animate-pop rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              {suggestions.map((s) => (
                <button key={s.id} onClick={() => choose(s)} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-primary_hover">
                  <MapPin size={13} className="text-slate-400" />
                  <span className="flex-1 truncate">{s.label}</span>
                  <span className="text-xs text-slate-400">{s.kind === 'city' ? 'mesto' : s.kind === 'street' ? 'ulica / put' : 'adresa'}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="Radijus pretrage">
            <Select
              inputSize="sm"
              value={radius}
              onChange={(e) => {
                const r = Number(e.target.value);
                setRadius(r);
                if (target) setUi({ highlightPoint: { lat: target.lat, lng: target.lng, label: target.label, radiusKm: r } });
              }}
            >
              {[0.2, 0.5, 1, 2, 5].map((r) => (
                <option key={r} value={r}>
                  {r < 1 ? `${r * 1000} m` : `${r} km`}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Period">
            <Select
              inputSize="sm"
              value={f.dateFrom === fmtIso(0) ? 'today' : f.dateFrom === fmtIso(-6) ? 'last7' : 'custom'}
              onChange={(e) => (e.target.value === 'today' ? setF({ dateFrom: fmtIso(0), dateTo: fmtIso(0) }) : setF({ dateFrom: fmtIso(-6), dateTo: fmtIso(0) }))}
            >
              <option value="today">Danas</option>
              <option value="last7">Poslednjih 7 dana</option>
              <option value="custom" disabled>
                {fmtDate(f.dateFrom)} – {fmtDate(f.dateTo)}
              </option>
            </Select>
          </Field>
          <div className="col-span-2 flex items-end sm:col-span-1">
            <Button size="sm" variant="primary" icon={Search} className="w-full" onClick={run}>
              Pretraži
            </Button>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-400">Pretražuje GPS tačke ruta za {ids.size} vozila.</p>
      </div>
      {target && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-500">
            <b className="text-primary">{hits.length}</b> prolazaka · {new Set(hits.map((h) => h.vehicleId)).size} vozila
          </span>
          {hits.length > 0 && (
            <Button size="xs" variant="outline" icon={RouteIcon} onClick={() => setUi({ highlightRouteIds: hits.map((h) => h.routeId), selectedRouteId: null })}>
              Prikaži sve rute na mapi
            </Button>
          )}
        </div>
      )}
      {target ? (
        <DataTable
          rows={hits}
          columns={cols}
          rowKey={(h) => h.routeId}
          dense
          hideSearch
          pageSize={compact ? 10 : 15}
          selectedKey={selectedRouteId}
          onRowClick={(h) => {
            selectRoute(h.routeId);
            setUi({ cursor: (h.time - new Date(ROUTES_BY_ID.get(h.routeId)!.start).getTime()) / 1000 });
          }}
          className="min-h-0 flex-1"
          empty={<EmptyState icon={MapPin} title="Nijedno vozilo nije prošlo ovuda" description="Povećajte radijus ili period pretrage." />}
        />
      ) : (
        <div className="flex-1 rounded-xl border border-dashed border-primary">
          <EmptyState icon={Search} title="Pretraga prolaska kroz lokaciju" description="Unesite adresu da biste videli koja izabrana vozila su prošla kroz tu lokaciju i u koje vreme." />
        </div>
      )}
    </div>
  );
}

export function useSelectedRoute() {
  const id = useUi((s) => s.selectedRouteId);
  const routes = useScopedRoutes();
  return useMemo(() => (id ? routes.find((r) => r.id === id) ?? null : null), [id, routes]);
}

export { routeEvents } from '@/hooks/useChecks';
import { useChecks } from '@/hooks/useChecks';
export { TrendingDown, TrendingUp };
