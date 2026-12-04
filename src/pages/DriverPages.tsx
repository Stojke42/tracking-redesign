import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { format, startOfDay, subDays } from 'date-fns';
import { Award, Car, Fuel, Gauge, Lock, MapPin, Nfc, Route as RouteIcon, Siren } from 'lucide-react';
import { Badge, Button, Card, CardHeader, DateRangePicker, EmptyState, PageHeader, ProgressBar, StatCard } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope, useScopedRoutes } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { useLive } from '@/store/live';
import { useUi } from '@/store/ui';
import { toast } from '@/store/toast';
import { FleetMap, FitBounds, FlyTo, RouteLayer, VehicleMarkers } from '@/components/map/FleetMap';
import { RouteTable } from '@/components/tracking/RouteTable';
import { RouteDetails, RoutePlaybackBar } from '@/components/tracking/RouteDetails';
import { routeEvents, useSelectedRoute } from '@/components/tracking/ReportViews';
import { VehicleStatusBadge } from '@/components/tracking/VehicleTree';
import { VehicleIllustration } from './garage/VehicleDetailPage';
import { fmtKm, fmtL, fmtNum, fmtRelative } from '@/lib/format';
import { filterRoutes } from '@/lib/routeFilter';
import { ROUTE_POINTS, EVENTS_BY_ROUTE } from '@/lib/seed';
import type { LatLng } from '@/lib/geo';

export function DriverDashboard() {
  const scope = useScope();
  const lk = useLookups();
  const db = useDb((s) => s.db);
  const identify = useDb((s) => s.identifyDriver);
  const positions = useLive((s) => s.positions);
  const routes = useScopedRoutes();
  const nav = useNavigate();
  const me = scope.employee!;
  const vehicle = scope.vehicles[0] ?? null;
  const defaultVehicle = db.vehicles.find((v) => v.defaultDriverId === me.id) ?? null;
  const ident = defaultVehicle ? db.driverIdentifications.find((i) => i.vehicleId === defaultVehicle.id) : null;
  const live = vehicle ? positions[vehicle.id] : null;
  const today = startOfDay(new Date()).getTime();
  const week = subDays(new Date(), 6).getTime();
  const todayRoutes = routes.filter((r) => new Date(r.start).getTime() >= today);
  const weekRoutes = routes.filter((r) => new Date(r.start).getTime() >= startOfDay(week).getTime());
  const km = (rs: typeof routes) => rs.reduce((s, r) => s + r.distanceKm, 0);
  const violations = weekRoutes.reduce((s, r) => s + (EVENTS_BY_ROUTE[r.id] ?? []).filter((e) => ['speeding', 'harsh_braking', 'harsh_acceleration', 'rpm'].includes(e.type)).length, 0);
  const score = Math.max(40, Math.round(100 - (violations / Math.max(km(weekRoutes) / 100, 1)) * 6));
  const daily = useMemo(() => {
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = startOfDay(subDays(new Date(), i)).getTime();
      const rs = routes.filter((r) => { const t = new Date(r.start).getTime(); return t >= d && t < d + 86400000; });
      out.push({ day: format(d, 'dd.MM.'), km: Math.round(km(rs)) });
    }
    return out;
  }, [routes]);

  return (
    <PageContainer>
      <PageHeader icon={Gauge} title={`Zdravo, ${me.firstName}`} subtitle="Vaše vožnje, dodeljeno vozilo i lična statistika" />
      <div className="grid gap-5 xl:grid-cols-3">
        <Card padded={false} className="overflow-hidden xl:col-span-2">
          {vehicle && live ? (
            <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <div className="p-5">
                <VehicleIllustration v={vehicle} className="mb-4 h-32" />
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold">{vehicle.registration}</h2>
                  <VehicleStatusBadge live={live} />
                </div>
                <div className="text-sm text-slate-500">{vehicle.name} · {lk.groups.get(vehicle.groupId)?.name}</div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><div className="text-[11px] text-slate-400">Brzina</div><b>{live.speed} km/h</b></div>
                  <div><div className="text-[11px] text-slate-400">Kontakt</div><b>{live.ignition ? 'Uključen' : 'Isključen'}</b></div>
                  <div><div className="text-[11px] text-slate-400">Kilometraža</div><b>{fmtKm(live.odometer, 0)}</b></div>
                  <div><div className="text-[11px] text-slate-400">Poslednji podatak</div><b>{fmtRelative(live.lastUpdate)}</b></div>
                </div>
                <div className="mt-3">
                  <div className="mb-1 flex justify-between text-[11px] text-slate-400"><span>Gorivo</span><span>{fmtNum(live.fuel, 1)} / {vehicle.tankCapacity} L</span></div>
                  <ProgressBar value={(live.fuel / vehicle.tankCapacity) * 100} tone="green" />
                </div>
                <div className="mt-4 flex items-center gap-1.5 text-xs text-emerald-600"><Nfc size={14} /> Identifikovani ste kao aktivni vozač ({ident?.method === 'rfid' ? 'RFID' : 'podrazumevani vozač'})</div>
              </div>
              <div className="h-72 md:h-auto">
                <FleetMap controls={false} center={[live.lat, live.lng]} zoom={12}>
                  <VehicleMarkers vehicles={[vehicle]} positions={positions} showTrails showLabels />
                  <FlyTo to={[live.lat, live.lng]} nonce={vehicle.id} zoom={12} />
                </FleetMap>
              </div>
            </div>
          ) : (
            <div className="p-5">
              <EmptyState
                icon={Lock}
                title="Nemate aktivno dodeljeno vozilo"
                description={defaultVehicle ? `Vozilo ${defaultVehicle.registration} trenutno koristi ${lk.empName(ident?.activeDriverId)} (RFID identifikacija). Kao podrazumevani vozač gubite pravo praćenja dok se ponovo ne identifikujete.` : 'Nijedno vozilo vam nije dodeljeno.'}
                action={defaultVehicle && <Button variant="primary" icon={Nfc} onClick={() => { identify(defaultVehicle.id, me.id, 'rfid'); toast.success('RFID identifikacija uspešna', `Ponovo ste aktivni vozač vozila ${defaultVehicle.registration}.`); }}>Identifikuj se RFID karticom</Button>}
              />
            </div>
          )}
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Ocena vožnje (7 dana)" icon={Award} />
            <div className="flex items-end gap-2"><span className="text-4xl font-semibold tracking-tight">{score}</span><span className="pb-1.5 text-sm text-slate-400">/ 100</span></div>
            <ProgressBar value={score} tone={score > 80 ? 'green' : score > 60 ? 'amber' : 'red'} className="mt-2" />
            <p className="mt-2 text-xs text-slate-500">{violations} prekršaja na {fmtKm(km(weekRoutes), 0)}</p>
          </Card>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={RouteIcon} label="Danas pređeno" value={fmtKm(km(todayRoutes))} tone="blue" />
        <StatCard icon={Car} label="Vožnji danas" value={todayRoutes.length} tone="green" />
        <StatCard icon={Fuel} label="Gorivo (7 dana)" value={fmtL(weekRoutes.reduce((s, r) => s + r.fuelUsed, 0), 0)} tone="amber" />
        <StatCard icon={Siren} label="Prekršaji (7 dana)" value={violations} tone="red" />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card>
          <CardHeader title="Kilometraža po danu" icon={RouteIcon} />
          <div className="h-52">
            <ResponsiveContainer>
              <BarChart data={daily} margin={{ left: -18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v: number) => [`${v} km`, 'Pređeno']} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="km" fill="#2b7fff" radius={[6, 6, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Moje poslednje vožnje" icon={MapPin} actions={<Button size="sm" variant="outline" onClick={() => nav('/driver/trips')}>Sve vožnje</Button>} />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {routes.slice().sort((a, b) => b.start.localeCompare(a.start)).slice(0, 6).map((r) => (
              <li key={r.id}>
                <button className="flex w-full items-center gap-3 py-2 text-left text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800/50" onClick={() => { useUi.getState().selectRoute(r.id); nav('/driver/trips'); }}>
                  <b className="w-24">{lk.reg(r.vehicleId)}</b>
                  <span className="w-32 text-slate-500">{new Date(r.start).toLocaleString('sr-Latn-RS', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                  <span className="flex-1 truncate">{r.startAddress} → {r.endAddress}</span>
                  <span>{fmtKm(r.distanceKm)}</span>
                  {r.eventCount > 0 && <Badge tone="amber">{r.eventCount}</Badge>}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </PageContainer>
  );
}

export function DriverTripsPage() {
  const routes = useScopedRoutes();
  const lk = useLookups();
  const ui = useUi();
  const route = useSelectedRoute();
  const geofences = useDb((s) => s.db.geofences);
  const list = useMemo(() => filterRoutes(routes, { ...ui.filters, search: '' }, { geofences, empName: lk.empName, reg: lk.reg }), [routes, ui.filters, geofences, lk]);
  const fit: LatLng[] = route ? (ROUTE_POINTS[route.id] ?? []).map((p) => [p[1], p[2]]) : [];
  return (
    <div className="flex h-full flex-col lg:flex-row">
      <div className="flex min-h-0 flex-col p-4 lg:w-[52%] lg:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-semibold">Moje vožnje</h1>
            <p className="text-xs text-slate-500">Lična istorija kretanja – vidljive su samo vožnje u kojima ste bili identifikovani vozač</p>
          </div>
          <DateRangePicker from={ui.filters.dateFrom} to={ui.filters.dateTo} onChange={(a, b) => ui.setFilters({ dateFrom: a, dateTo: b })} />
        </div>
        {route ? (
          <div className="thin-scroll min-h-0 flex-1 overflow-y-auto"><RouteDetails route={route} onBack={() => ui.selectRoute(null)} /></div>
        ) : list.length ? (
          <RouteTable routes={list} compact />
        ) : (
          <EmptyState icon={RouteIcon} title="Nema vožnji u periodu" description="Izaberite drugi period." />
        )}
      </div>
      <div className="relative min-h-[380px] flex-1 border-l border-slate-200/80 dark:border-slate-800">
        <FleetMap toggles={['events']} overlay={route && <div className="pointer-events-none absolute inset-x-3 bottom-5 z-[500] flex justify-center"><RoutePlaybackBar route={route} /></div>}>
          {route && <RouteLayer routeId={route.id} events={routeEvents(route.id)} showEvents={ui.mapToggles.events} cursor={ui.cursor} vehicleType={lk.vehicles.get(route.vehicleId)?.type} highlightEventId={ui.highlightEventId} />}
          <FitBounds points={fit} nonce={route?.id ?? 'none'} />
        </FleetMap>
        {!route && <div className="pointer-events-none absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white/95 px-4 py-2 text-sm text-slate-600 shadow-panel dark:bg-slate-900/95 dark:text-slate-300">Izaberite vožnju za prikaz na mapi</div>}
      </div>
    </div>
  );
}
