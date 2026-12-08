import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { format, startOfDay, subDays } from 'date-fns';
import { Activity, BellRing, Building2, Car, CircleParking, Fuel, LayoutDashboard, Route as RouteIcon, Users, WifiOff, Wrench } from 'lucide-react';
import { Card, CardHeader, DataTable, PageHeader, StatCard, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useScope, useScopedEvents, useScopedRoutes } from '@/hooks/useScope';
import { useLive } from '@/store/live';
import { useDb } from '@/store/db';
import { useSession } from '@/store/session';
import { EVENT_META, EVENT_TYPES } from '@/lib/labels';
import { fmtKm, fmtL, fmtNum } from '@/lib/format';
import { bucketOf } from './MaintenancePage';
import { ExpiryOverview } from '@/components/garage/GarageStats';
import type { Customer } from '@/types';

const tip = { contentStyle: { borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12, boxShadow: '0 10px 30px -12px rgba(15,33,71,.25)' } };
const axis = { tick: { fontSize: 11, fill: '#94a3b8' }, axisLine: false, tickLine: false } as const;

export function DashboardPage() {
  const scope = useScope();
  const routes = useScopedRoutes();
  const events = useScopedEvents();
  const positions = useLive((s) => s.positions);
  const db = useDb((s) => s.db);
  const theme = useSession((s) => s.theme);
  const nav = useNavigate();
  const grid = theme === 'dark' ? '#334155' : '#e2e8f0';
  const today = startOfDay(new Date()).getTime();

  const live = useMemo(() => {
    const c = { moving: 0, parked: 0, offline: 0, nogps: 0 };
    for (const v of scope.vehicles) {
      const s = positions[v.id]?.state ?? 'nogps';
      if (s === 'moving') c.moving++;
      else if (s === 'parked' || s === 'idle') c.parked++;
      else if (s === 'offline') c.offline++;
      else c.nogps++;
    }
    return c;
  }, [scope.vehicles, positions]);

  const todayRoutes = routes.filter((r) => new Date(r.start).getTime() >= today);
  const kmToday = todayRoutes.reduce((s, r) => s + r.distanceKm, 0);
  const fuelToday = todayRoutes.reduce((s, r) => s + r.fuelUsed, 0);
  const driversToday = new Set(todayRoutes.map((r) => r.driverId)).size;
  const alertsToday = db.notifications.filter((n) => n.type === 'alert' && scope.customerIds.has(n.customerId) && (!n.vehicleId || scope.vehicleIds.has(n.vehicleId)) && new Date(n.timestamp).getTime() >= today).length;
  const tasks = db.maintenance.filter((t) => scope.vehicleIds.has(t.vehicleId));
  const upcoming = tasks.filter((t) => ['today', 'week'].includes(bucketOf(t))).length;

  const daily = useMemo(() => {
    const out = [];
    for (let i = 7; i >= 0; i--) {
      const d = startOfDay(subDays(new Date(), i)).getTime();
      const rs = routes.filter((r) => { const t = new Date(r.start).getTime(); return t >= d && t < d + 86400000; });
      const km = rs.reduce((s, r) => s + r.distanceKm, 0);
      const l = rs.reduce((s, r) => s + r.fuelUsed, 0);
      const active = new Set(rs.map((r) => r.vehicleId)).size;
      out.push({ day: format(d, 'dd.MM.'), km: Math.round(km), fuel: Math.round(l), avg: km ? Math.round((l / km) * 1000) / 10 : 0, util: scope.trackableVehicleIds.size ? Math.round((active / scope.trackableVehicleIds.size) * 100) : 0, business: rs.filter((r) => r.type === 'business').length, private: rs.filter((r) => r.type === 'private').length });
    }
    return out;
  }, [routes, scope.trackableVehicleIds.size]);

  const byEvent = useMemo(() => EVENT_TYPES.map((t) => ({ name: EVENT_META[t].label, value: events.filter((e) => e.type === t).length, color: EVENT_META[t].color })).filter((x) => x.value).sort((a, b) => b.value - a.value), [events]);
  const routeTypes = [
    { name: 'Poslovne', value: routes.filter((r) => r.type === 'business').length, color: '#2b7fff' },
    { name: 'Privatne', value: routes.filter((r) => r.type === 'private').length, color: '#8b5cf6' },
    { name: 'Neklasifikovane', value: routes.filter((r) => r.type === 'unclassified').length, color: '#cbd5e1' },
  ];
  const maint = [
    { name: 'Kasni', value: tasks.filter((t) => bucketOf(t) === 'overdue').length, color: '#ef4444' },
    { name: 'Danas', value: tasks.filter((t) => bucketOf(t) === 'today').length, color: '#f59e0b' },
    { name: 'Ove nedelje', value: tasks.filter((t) => bucketOf(t) === 'week').length, color: '#2b7fff' },
    { name: 'Predstojeće', value: tasks.filter((t) => bucketOf(t) === 'upcoming').length, color: '#94a3b8' },
    { name: 'Završeno', value: tasks.filter((t) => bucketOf(t) === 'completed').length, color: '#10b981' },
  ];

  return (
    <PageContainer>
      <PageHeader icon={LayoutDashboard} title="Analitika flote" subtitle={`${scope.customers.map((c) => c.name).join(', ')} · podaci uživo i istorija poslednjih 8 dana`} />
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
        <StatCard icon={Car} label="Dostupna vozila" value={scope.vehicles.length} tone="blue" onClick={() => nav('/map')} hint={`${scope.trackableVehicleIds.size} sa GPS uređajem`} />
        <StatCard icon={Activity} label="U pokretu" value={live.moving} tone="green" onClick={() => nav('/map')} />
        <StatCard icon={CircleParking} label="Parkirano" value={live.parked} tone="cyan" />
        <StatCard icon={WifiOff} label="Offline / bez GPS" value={`${live.offline} / ${live.nogps}`} tone="slate" />
        <StatCard icon={RouteIcon} label="Pređeno danas" value={fmtKm(kmToday, 0)} tone="violet" onClick={() => nav('/reports')} />
        <StatCard icon={Fuel} label="Gorivo danas" value={fmtL(fuelToday, 0)} tone="amber" />
        <StatCard icon={Users} label="Aktivni vozači danas" value={driversToday} tone="blue" />
        <StatCard icon={BellRing} label="Alarmi danas" value={alertsToday} tone="red" onClick={() => scope.can('alerts.view') && nav('/alerts?tab=history')} />
        <StatCard icon={Wrench} label="Održavanje (7 dana)" value={upcoming} tone="amber" onClick={() => scope.can('maintenance.view') && nav('/maintenance')} />
        <StatCard icon={RouteIcon} label="Vožnji danas" value={todayRoutes.length} tone="slate" />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Dnevna kilometraža" subtitle="Ukupno pređeno po danu" icon={RouteIcon} />
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={daily} margin={{ left: -10, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                <XAxis dataKey="day" {...axis} />
                <YAxis {...axis} />
                <Tooltip {...tip} formatter={(v: number) => [`${fmtNum(v)} km`, 'Pređeno']} />
                <Bar dataKey="km" fill="#2b7fff" radius={[6, 6, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader title="Poslovne i privatne vožnje" subtitle="Automatska klasifikacija" icon={RouteIcon} />
          <Donut data={routeTypes} />
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Trend potrošnje goriva" subtitle="Litara po danu i prosečna potrošnja" icon={Fuel} />
          <div className="h-64">
            <ResponsiveContainer>
              <ComposedChart data={daily} margin={{ left: -10, right: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                <XAxis dataKey="day" {...axis} />
                <YAxis yAxisId="l" {...axis} />
                <YAxis yAxisId="a" orientation="right" {...axis} />
                <Tooltip {...tip} formatter={(v: number, n: string) => (n === 'fuel' ? [`${fmtNum(v)} L`, 'Gorivo'] : [`${fmtNum(v, 1)} L/100 km`, 'Prosek'])} />
                <Legend formatter={(v) => (v === 'fuel' ? 'Gorivo (L)' : 'Prosek (L/100 km)')} wrapperStyle={{ fontSize: 12 }} />
                <Bar yAxisId="l" dataKey="fuel" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={36} fillOpacity={0.85} />
                <Line yAxisId="a" dataKey="avg" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader title="Status održavanja" icon={Wrench} />
          <Donut data={maint} />
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Iskorišćenost flote" subtitle="% vozila sa GPS-om koja su imala bar jednu vožnju" icon={Activity} />
          <div className="h-56">
            <ResponsiveContainer>
              <AreaChart data={daily} margin={{ left: -10, right: 8 }}>
                <defs>
                  <linearGradient id="ug" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8b5cf6" stopOpacity={0.35} /><stop offset="1" stopColor="#8b5cf6" stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                <XAxis dataKey="day" {...axis} />
                <YAxis {...axis} domain={[0, 100]} unit="%" />
                <Tooltip {...tip} formatter={(v: number) => [`${v} %`, 'Iskorišćenost']} />
                <Area dataKey="util" stroke="#8b5cf6" strokeWidth={2.5} fill="url(#ug)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader title="Događaji po kategoriji" subtitle="Poslednjih 8 dana" icon={BellRing} />
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={byEvent} layout="vertical" margin={{ left: 10, right: 16 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={130} {...axis} />
                <Tooltip {...tip} formatter={(v: number) => [v, 'Broj']} />
                <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={14}>{byEvent.map((e) => <Cell key={e.name} fill={e.color} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
      {scope.user?.role === 'superadmin' && <GlobalStats />}
      {scope.can('garage.view') && <ExpiryOverview />}
    </PageContainer>
  );
}

function Donut({ data }: { data: { name: string; value: number; color: string }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-44 w-44 shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={52} outerRadius={78} paddingAngle={2} stroke="none">{data.map((d) => <Cell key={d.name} fill={d.color} />)}</Pie>
            <Tooltip {...tip} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-xl font-semibold text-primary">{total}</div>
          <div className="text-xs uppercase text-slate-400">ukupno</div>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2 text-xs">
            <span className="h-2.5 w-2.5 shrink-0 rounded-xs" style={{ background: d.color }} />
            <span className="flex-1 truncate text-tertiary">{d.name}</span>
            <b className="tabular-nums">{d.value}</b>
            <span className="w-9 text-right tabular-nums text-slate-400">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GlobalStats() {
  const db = useDb((s) => s.db);
  const nav = useNavigate();
  const cols: Column<Customer>[] = [
    { key: 'n', header: 'Klijent', render: (c) => <b className="font-semibold">{c.name}</b>, sortValue: (c) => c.name },
    { key: 'v', header: 'Vozila', render: (c) => db.vehicles.filter((v) => v.customerId === c.id).length, align: 'right' },
    { key: 'd', header: 'GPS uređaji', render: (c) => db.gpsDevices.filter((d) => d.customerId === c.id).length, align: 'right' },
    { key: 'e', header: 'Zaposleni', render: (c) => db.employees.filter((e) => e.customerId === c.id).length, align: 'right' },
    { key: 'g', header: 'Grupe', render: (c) => db.groups.filter((g) => g.customerId === c.id).length, align: 'right' },
    { key: 'p', header: 'Paket', render: (c) => c.plan },
  ];
  return (
    <Card className="mt-5">
      <CardHeader title="Globalna statistika platforme" subtitle="Vidljivo samo SuperAdmin ulozi" icon={Building2} />
      <DataTable rows={db.customers} columns={cols} rowKey={(c) => c.id} onRowClick={(c) => nav(`/customers/${c.id}`)} hideSearch dense />
    </Card>
  );
}
