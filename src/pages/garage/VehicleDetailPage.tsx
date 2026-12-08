import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { format, startOfDay, subDays } from 'date-fns';
import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  Fuel,
  Gauge,
  History,
  Link2,
  MapPin,
  Nfc,
  Pencil,
  Plus,
  Route as RouteIcon,
  Upload,
  Users,
  Wrench,
} from 'lucide-react';
import { Avatar, Badge, Button, Card, CardHeader, DataTable, EmptyState, KeyValue, ProgressBar, Select, Tabs, cn, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope, useScopedFuelEvents, useScopedRoutes } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { useLive } from '@/store/live';
import { useUi } from '@/store/ui';
import { VehicleFormModal } from '@/components/forms/VehicleForm';
import { ImmobilizerControl } from '@/components/tracking/ImmobilizerControl';
import { TireChangesView } from '@/components/garage/TireChanges';
import { TireSetsView, TiresList } from '@/components/forms/TireComponents';
import { InventoryList } from '@/components/forms/InventoryComponents';
import { MaintenanceTaskModal } from '@/components/forms/MaintenanceTaskModal';
import { AssignDeviceDialog, DeviceStatusBadge } from '@/components/telemetry/DeviceComponents';
import { TelemetryPanel } from '@/components/telemetry/TelemetryPanel';
import { VehicleStatusBadge } from '@/components/tracking/VehicleTree';
import { RouteTable } from '@/components/tracking/RouteTable';
import { MAINTENANCE_CATEGORY_LABELS, PRIORITY_LABELS, PRIORITY_TONE, TASK_STATUS_LABELS, VEHICLE_TYPE_ICONS, VEHICLE_TYPE_LABELS } from '@/lib/labels';
import { fmtDate, fmtDateTime, fmtKm, fmtL, fmtNum, fmtRelative, fmtSigned } from '@/lib/format';
import { toast } from '@/store/toast';
import { PhotoViewer, useVehiclePhoto } from '@/components/media/Photos';
import { vehicleGroupIds } from '@/lib/scope';
import type { MaintenanceTask, Vehicle } from '@/types';

type Tab = 'overview' | 'specs' | 'gps' | 'drivers' | 'routes' | 'fuel' | 'maintenance' | 'tires' | 'insurance' | 'equipment' | 'documents' | 'activity';

export function VehicleIllustration({ v, className }: { v: Vehicle; className?: string }) {
  const photo = useVehiclePhoto(v.id);
  const [zoom, setZoom] = useState<number | null>(null);
  const Icon = VEHICLE_TYPE_ICONS[v.type];
  if (photo)
    return (
      <>
        <button type="button" onClick={() => setZoom(0)} className={cn('relative overflow-hidden rounded-xl bg-secondary ring-1 ring-secondary', className)} aria-label="Uvećaj sliku vozila" title="Slika iz brendiranja vozila">
          <img src={photo} alt={`Vozilo ${v.registration}`} className="h-full w-full object-cover" />
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-md bg-white px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-navy-900 shadow-sm">{v.registration}</div>
        </button>
        <PhotoViewer photos={[photo]} index={zoom} onIndex={setZoom} title={`${v.registration} – ${v.name}`} />
      </>
    );
  const gradient = { car: 'from-sky-500 to-brand-700', van: 'from-brand-500 to-navy-700', truck: 'from-amber-500 to-orange-700', bus: 'from-emerald-500 to-teal-700', other: 'from-yellow-500 to-amber-700' }[v.type];
  return (
    <div className={cn('relative flex items-center justify-center overflow-hidden rounded-xl bg-linear-to-br text-white', gradient, className)}>
      <svg className="absolute inset-0 h-full w-full opacity-20" aria-hidden>
        <circle cx="85%" cy="15%" r="60" fill="white" />
        <circle cx="10%" cy="110%" r="80" fill="white" />
      </svg>
      <Icon size={64} strokeWidth={1.4} className="relative drop-shadow-lg" />
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-md bg-white px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-navy-900 shadow-sm">{v.registration}</div>
    </div>
  );
}

export function VehicleDetailPage() {
  const { id } = useParams();
  const scope = useScope();
  const vehicle = scope.vehicles.find((v) => v.id === id);
  const nav = useNavigate();
  if (!vehicle)
    return (
      <PageContainer>
        <EmptyState icon={Gauge} title="Vozilo nije dostupno" description="Vozilo ne postoji ili nije u vašem opsegu pristupa." action={<Button onClick={() => nav('/garage/vehicles')}>Nazad na listu vozila</Button>} />
      </PageContainer>
    );
  return <VehicleDetail v={vehicle} />;
}

function VehicleDetail({ v }: { v: Vehicle }) {
  const scope = useScope();
  const lk = useLookups();
  const nav = useNavigate();
  const live = useLive((s) => s.positions[v.id]);
  const idents = useDb((s) => s.db.driverIdentifications);
  const tasks = useDb((s) => s.db.maintenance).filter((t) => t.vehicleId === v.id);
  const activity = useDb((s) => s.db.activityLog).filter((a) => a.entityId === v.id || (v.gpsDeviceId && a.entityId === v.gpsDeviceId));
  const identify = useDb((s) => s.identifyDriver);
  const setUi = useUi((s) => s.set);
  const selectRoute = useUi((s) => s.selectRoute);
  const routes = useScopedRoutes().filter((r) => r.vehicleId === v.id);
  const fuelEvents = useScopedFuelEvents().filter((f) => f.vehicleId === v.id);
  const [tab, setTab] = useState<Tab>('overview');
  const [edit, setEdit] = useState(false);
  const [assign, setAssign] = useState(false);
  const [taskModal, setTaskModal] = useState<MaintenanceTask | null | 'new'>(null);
  const device = v.gpsDeviceId ? lk.devices.get(v.gpsDeviceId) ?? null : null;
  const ident = idents.find((i) => i.vehicleId === v.id);
  const Icon = VEHICLE_TYPE_ICONS[v.type];
  const isShared = scope.sharedVehicleIds.has(v.id);
  const canEdit = scope.can('vehicles.edit') && !isShared;
  const myGroups = vehicleGroupIds(v).filter((g) => scope.groupIds.has(g)).map((g) => lk.groups.get(g)!).filter(Boolean);
  const sharedOut = (v.sharedGroupIds ?? []).map((g) => lk.groups.get(g)).filter((g) => g && g.customerId !== v.customerId).map((g) => `${g!.name} (${lk.customers.get(g!.customerId)?.name})`);
  const today = startOfDay(new Date()).getTime();
  const todayKm = routes.filter((r) => new Date(r.start).getTime() >= today).reduce((s, r) => s + r.distanceKm, 0);
  const openTasks = tasks.filter((t) => t.status !== 'completed');
  const fuelPct = live ? (live.fuel / v.tankCapacity) * 100 : 0;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Pregled' },
    { id: 'specs', label: 'Tehničke specifikacije' },
    ...(scope.can('telemetry.view') ? [{ id: 'gps' as Tab, label: 'GPS i telemetrija' }] : []),
    { id: 'drivers', label: 'Vozači' },
    ...(scope.can('routes.view') ? [{ id: 'routes' as Tab, label: 'Rute' }, { id: 'fuel' as Tab, label: 'Gorivo' }] : []),
    { id: 'maintenance', label: 'Održavanje' },
    { id: 'tires', label: 'Gume' },
    { id: 'insurance', label: 'Osiguranje' },
    { id: 'equipment', label: 'Oprema' },
    { id: 'documents', label: 'Dokumenta' },
    { id: 'activity', label: 'Istorija aktivnosti' },
  ];

  const showOnMap = () => {
    setUi({ selectedVehicleIds: Array.from(new Set([...useUi.getState().selectedVehicleIds, v.id])), focusVehicleId: v.id, popupVehicleId: v.id, vehiclePanelOpen: true });
    nav('/map');
  };

  return (
    <PageContainer>
      <button onClick={() => nav(-1)} className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
        <ArrowLeft size={14} /> Nazad
      </button>
      <Card padded={false} className="mb-5 overflow-hidden">
        <div className="flex flex-col gap-5 p-5 md:flex-row">
          <VehicleIllustration v={v} className="h-40 w-full shrink-0 md:w-64" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-primary">{v.registration}</h1>
              {v.status === 'inactive' ? <Badge>Neaktivno</Badge> : <VehicleStatusBadge live={live} />}
              <Badge tone="blue" icon={Icon}>{VEHICLE_TYPE_LABELS[v.type]}</Badge>
            </div>
            <div className="mt-0.5 text-sm text-slate-500">
              {v.make} {v.model} · {v.year} · {myGroups.length > 1 ? 'grupe' : 'grupa'} <b className="font-medium text-secondary">{myGroups.map((g) => g.name).join(', ') || '—'}</b> · {lk.customers.get(v.customerId)?.name}
              {isShared && <Badge tone="violet" className="ml-2">Deljeno vozilo – samo pregled</Badge>}
              {!isShared && sharedOut.length > 0 && <span className="ml-2 text-xs text-tertiary">· deljeno sa: {sharedOut.join(', ')}</span>}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi label="Kilometraža" value={fmtKm(live?.odometer ?? v.odometer, 0)} />
              <Kpi label="Danas pređeno" value={fmtKm(todayKm)} />
              <Kpi label="Normativ" value={`${fmtNum(v.normative, 1)} L/100 km`} />
              <Kpi label="Otvoreni zadaci" value={String(openTasks.length)} warn={openTasks.some((t) => new Date(t.dueDate).getTime() < Date.now())} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {canEdit && <Button size="sm" variant="primary" icon={Pencil} onClick={() => setEdit(true)}>Izmeni vozilo</Button>}
              {scope.can('tracking.view') && v.gpsDeviceId && <Button size="sm" variant="outline" icon={MapPin} onClick={showOnMap}>Prikaži na mapi</Button>}
              {scope.can('maintenance.manage') && <Button size="sm" variant="outline" icon={Wrench} onClick={() => setTaskModal('new')}>Novi servisni zadatak</Button>}
              {scope.can('devices.manage') && <Button size="sm" variant="outline" icon={Link2} onClick={() => setAssign(true)}>{device ? 'Zameni GPS uređaj' : 'Dodeli GPS uređaj'}</Button>}
              <ImmobilizerControl vehicle={v} />
            </div>
          </div>
        </div>
        <Tabs className="px-5" value={tab} onChange={setTab} tabs={tabs} />
      </Card>

      {tab === 'overview' && (
        <div className="grid gap-5 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="Trenutno stanje" subtitle={live?.lastUpdate ? `Poslednji podatak ${fmtRelative(live.lastUpdate)}` : 'Nema GPS podataka'} icon={Gauge} />
            {live && live.state !== 'nogps' ? (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                <KeyValue cols={1} items={[{ label: 'Brzina', value: `${live.speed} km/h` }, { label: 'Kontakt', value: live.ignition ? 'Uključen' : 'Isključen' }]} />
                <KeyValue cols={1} items={[{ label: 'Vozač', value: lk.empName(ident?.activeDriverId ?? v.defaultDriverId) }, { label: 'Identifikacija', value: ident?.method === 'rfid' ? 'RFID kartica' : 'Podrazumevani vozač' }]} />
                <KeyValue cols={1} items={[{ label: 'Pozicija', value: <span className="font-mono text-xs">{live.lat.toFixed(5)}, {live.lng.toFixed(5)}</span> }, { label: 'Napon', value: `${fmtNum(live.extVoltage, 1)} V` }]} />
                <div>
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-400">Gorivo</div>
                  <div className="mb-1.5 mt-0.5 text-sm font-medium">{fmtL(live.fuel)} / {v.tankCapacity} L</div>
                  <ProgressBar value={fuelPct} tone={fuelPct < 20 ? 'red' : fuelPct < 35 ? 'amber' : 'green'} />
                </div>
              </div>
            ) : (
              <EmptyState icon={Cpu} title="Vozilo nema GPS uređaj" description="Dodelite GPS uređaj da bi se vozilo pratilo na mapi i beležila istorija kretanja." />
            )}
          </Card>
          <Card>
            <CardHeader title="Predstojeće održavanje" icon={Wrench} />
            <ul className="space-y-2">
              {openTasks.slice(0, 5).map((t) => (
                <li key={t.id} className="flex items-center gap-2.5 text-sm">
                  <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABELS[t.priority]}</Badge>
                  <span className="flex-1 truncate">{t.title}</span>
                  <span className={cn('text-xs', new Date(t.dueDate).getTime() < Date.now() ? 'font-semibold text-red-600' : 'text-slate-500')}>{fmtDate(t.dueDate)}</span>
                </li>
              ))}
              {openTasks.length === 0 && <li className="text-xs text-slate-400">Nema otvorenih zadataka.</li>}
            </ul>
          </Card>
          <Card className="xl:col-span-3">
            <CardHeader title="Poslednje aktivnosti" icon={History} />
            <ActivityList items={activity.slice(0, 6)} />
          </Card>
        </div>
      )}

      {tab === 'specs' && (
        <Card>
          <CardHeader title="Tehničke specifikacije" icon={FileText} actions={canEdit && <Button size="sm" variant="outline" icon={Pencil} onClick={() => setEdit(true)}>Izmeni</Button>} />
          <KeyValue
            cols={3}
            items={[
              { label: 'Registracija', value: v.registration },
              { label: 'Proizvođač', value: v.make },
              { label: 'Model', value: v.model },
              { label: 'Godište', value: v.year },
              { label: 'Tip vozila', value: VEHICLE_TYPE_LABELS[v.type] },
              { label: 'VIN', value: <span className="font-mono">{v.vin}</span> },
              { label: 'Boja', value: v.color },
              { label: 'Gorivo', value: v.fuelType },
              { label: 'Motor', value: v.engine },
              { label: 'Snaga', value: `${v.power} kW` },
              { label: 'Rezervoar', value: `${v.tankCapacity} L` },
              { label: 'Normativ potrošnje', value: `${fmtNum(v.normative, 1)} L/100 km` },
              { label: 'Kilometraža', value: fmtKm(v.odometer, 0) },
              { label: 'Ograničenje brzine', value: `${v.speedLimit} km/h` },
              { label: 'Broj sedišta', value: v.seats },
              { label: 'Nosivost', value: `${fmtNum(v.maxLoadKg)} kg` },
              { label: 'Registracija važi do', value: fmtDate(v.registrationExpiry) },
              { label: 'Napomena', value: v.notes || '—' },
            ]}
          />
        </Card>
      )}

      {tab === 'gps' && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Card>
            <CardHeader title="GPS uređaj" icon={Cpu} actions={scope.can('devices.manage') && <Button size="sm" variant="outline" icon={Link2} onClick={() => setAssign(true)}>{device ? 'Zameni' : 'Dodeli'}</Button>} />
            {device ? (
              <KeyValue cols={1} items={[{ label: 'Model', value: device.model }, { label: 'IMEI', value: <span className="font-mono">{device.imei}</span> }, { label: 'Serijski broj', value: device.serial }, { label: 'Firmware', value: device.firmware }, { label: 'SIM', value: `${device.simNumber} (${device.simOperator})` }, { label: 'Status', value: <DeviceStatusBadge status={device.status} /> }, { label: 'Ugrađen', value: fmtDate(device.installedAt) }]} />
            ) : (
              <EmptyState icon={Cpu} title="Nema GPS uređaja" description="Ovo vozilo nema dodeljen primarni GPS uređaj." />
            )}
          </Card>
          <Card>
            <CardHeader title="Telemetrija uživo" subtitle="Poslednji podaci sa uređaja" icon={Gauge} />
            {device ? <TelemetryPanel device={device} vehicle={v} /> : <div className="text-sm text-slate-400">—</div>}
          </Card>
        </div>
      )}

      {tab === 'drivers' && <DriversTab v={v} routes={routes} onIdentify={identify} />}

      {tab === 'routes' && (
        <Card>
          <CardHeader title="Istorija ruta" subtitle={`${routes.length} vožnji u poslednjih 8 dana · klik otvara rutu na mapi`} icon={RouteIcon} />
          <div className="flex h-[560px] flex-col">
            <RouteTable
              routes={routes}
              onOpen={(id) => {
                setUi({ selectedVehicleIds: [v.id], reportPanelOpen: true, filters: { ...useUi.getState().filters, dateFrom: format(subDays(new Date(), 7), 'yyyy-MM-dd'), dateTo: format(new Date(), 'yyyy-MM-dd') } });
                selectRoute(id);
                nav(scope.can('tracking.view') ? '/map' : '/reports');
              }}
            />
          </div>
        </Card>
      )}

      {tab === 'fuel' && <FuelTab v={v} routes={routes} fuelEvents={fuelEvents} />}

      {tab === 'maintenance' && (
        <div className="space-y-5">
          <Card>
            <CardHeader title="Zadaci održavanja" icon={Wrench} actions={scope.can('maintenance.manage') && <Button size="sm" variant="primary" icon={Plus} onClick={() => setTaskModal('new')}>Novi zadatak</Button>} />
            <TaskTable tasks={tasks} onOpen={(t) => scope.can('maintenance.manage') && setTaskModal(t)} />
          </Card>
          <Card>
            <CardHeader title="Servisna istorija" icon={History} />
            <InventoryList category="service_records" vehicleId={v.id} compact />
          </Card>
          <Card>
            <CardHeader title="Prijavljeni kvarovi" icon={Wrench} />
            <InventoryList category="defects" vehicleId={v.id} compact />
          </Card>
        </div>
      )}

      {tab === 'tires' && (
        <div className="space-y-5">
          <div>
            <h3 className="mb-1 text-md font-semibold text-primary">Kompleti guma</h3>
            <p className="mb-3 text-sm text-tertiary">Na vozilu može biti montiran samo jedan komplet; ostali vezani kompleti su demontirani.</p>
            <TireSetsView vehicleId={v.id} />
          </div>
          <Card><CardHeader title="Zamena guma" subtitle="Zakazane i izvršene zamene kompleta za ovo vozilo" /><TireChangesView vehicleId={v.id} /></Card>
          <Card><CardHeader title="Gume na vozilu i u vezanim kompletima" /><TiresList vehicleId={v.id} /></Card>
        </div>
      )}
      {tab === 'insurance' && <Card><CardHeader title="Polise osiguranja" /><InventoryList category="insurance" vehicleId={v.id} compact /></Card>}
      {tab === 'equipment' && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card><CardHeader title="Prva pomoć" /><InventoryList category="first_aid" vehicleId={v.id} compact /></Card>
          <Card><CardHeader title="Protivpožarna oprema" /><InventoryList category="fire_equipment" vehicleId={v.id} compact /></Card>
          <Card><CardHeader title="TAG uređaji" /><InventoryList category="toll_tags" vehicleId={v.id} compact /></Card>
          <Card><CardHeader title="Gorivne kartice" /><InventoryList category="fuel_cards" vehicleId={v.id} compact /></Card>
          <Card className="xl:col-span-2"><CardHeader title="Brendiranje" /><InventoryList category="branding" vehicleId={v.id} compact /></Card>
        </div>
      )}
      {tab === 'documents' && <DocumentsTab v={v} />}
      {tab === 'activity' && (
        <Card>
          <CardHeader title="Istorija aktivnosti" subtitle="Sve promene nad vozilom i njegovim GPS uređajem" icon={History} />
          <ActivityList items={activity} />
        </Card>
      )}

      <VehicleFormModal open={edit} onClose={() => setEdit(false)} vehicle={v} />
      <AssignDeviceDialog open={assign} onClose={() => setAssign(false)} vehicle={v} />
      <MaintenanceTaskModal open={taskModal !== null} onClose={() => setTaskModal(null)} task={taskModal === 'new' ? null : taskModal} defaultVehicleId={v.id} />
    </PageContainer>
  );
}

function Kpi({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</div>
      <div className={cn('text-[15px] font-semibold text-primary', warn && 'text-red-600 dark:text-red-400')}>{value}</div>
    </div>
  );
}

export function ActivityList({ items }: { items: { id: string; timestamp: string; userName: string; action: string }[] }) {
  if (!items.length) return <div className="py-6 text-center text-xs text-slate-400">Nema zabeleženih aktivnosti.</div>;
  return (
    <ol className="relative space-y-3 border-l-2 border-slate-100 pl-4 dark:border-slate-800">
      {items.map((a) => (
        <li key={a.id} className="relative">
          <span className="absolute left-[-21px] top-1 h-2.5 w-2.5 rounded-full bg-brand-500 ring-4 ring-white dark:ring-slate-900" />
          <div className="text-sm font-medium text-primary">{a.action}</div>
          <div className="text-xs text-slate-400">{fmtDateTime(a.timestamp)} · {a.userName}</div>
        </li>
      ))}
    </ol>
  );
}

export function TaskTable({ tasks, onOpen }: { tasks: MaintenanceTask[]; onOpen?: (t: MaintenanceTask) => void }) {
  const lk = useLookups();
  const cols: Column<MaintenanceTask>[] = [
    { key: 'title', header: 'Zadatak', render: (t) => <span className="font-medium">{t.title}</span>, sortValue: (t) => t.title },
    { key: 'cat', header: 'Kategorija', render: (t) => MAINTENANCE_CATEGORY_LABELS[t.category], hideOnMobile: true },
    { key: 'due', header: 'Rok', render: (t) => <span className={t.status !== 'completed' && new Date(t.dueDate).getTime() < Date.now() ? 'font-semibold text-red-600' : ''}>{fmtDate(t.dueDate)}</span>, sortValue: (t) => t.dueDate },
    { key: 'km', header: 'Rok km', render: (t) => (t.dueMileage ? fmtKm(t.dueMileage, 0) : '—'), align: 'right', hideOnMobile: true },
    { key: 'as', header: 'Odgovoran', render: (t) => lk.empName(t.assigneeId), hideOnMobile: true },
    { key: 'pr', header: 'Prioritet', render: (t) => <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABELS[t.priority]}</Badge> },
    { key: 'st', header: 'Status', render: (t) => <Badge tone={t.status === 'completed' ? 'green' : t.status === 'in_progress' ? 'blue' : 'slate'}>{TASK_STATUS_LABELS[t.status]}</Badge> },
  ];
  return <DataTable rows={tasks} columns={cols} rowKey={(t) => t.id} onRowClick={onOpen} dense pageSize={8} initialSort={{ key: 'due', dir: 'asc' }} />;
}

function DriversTab({ v, routes, onIdentify }: { v: Vehicle; routes: ReturnType<typeof useScopedRoutes>; onIdentify: (vid: string, eid: string | null, m?: 'rfid' | 'default') => void }) {
  const scope = useScope();
  const lk = useLookups();
  const idents = useDb((s) => s.db.driverIdentifications);
  const ident = idents.find((i) => i.vehicleId === v.id);
  const [sel, setSel] = useState('');
  const stats = useMemo(() => {
    const m = new Map<string, { trips: number; km: number }>();
    for (const r of routes) {
      const s = m.get(r.driverId) ?? { trips: 0, km: 0 };
      s.trips++;
      s.km += r.distanceKm;
      m.set(r.driverId, s);
    }
    return Array.from(m.entries()).sort((a, b) => b[1].km - a[1].km);
  }, [routes]);
  const candidates = scope.employees.filter((e) => e.customerId === v.customerId);
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card>
        <CardHeader title="Vozači vozila" icon={Users} />
        <div className="space-y-3">
          <DriverRow label="Podrazumevani vozač" name={lk.empName(v.defaultDriverId)} />
          <DriverRow label="Aktivni (identifikovani) vozač" name={lk.empName(ident?.activeDriverId)} hint={ident ? `${ident.method === 'rfid' ? 'RFID' : 'Podrazumevano'} · ${fmtDateTime(ident.identifiedAt)}` : undefined} />
        </div>
        {(scope.can('vehicles.edit') || scope.can('employees.manage')) && (
          <div className="mt-5 rounded-xl border border-slate-200/80 p-3.5 dark:border-slate-800">
            <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold"><Nfc size={15} className="text-brand-600" /> Ručna identifikacija vozača</div>
            <p className="mb-2.5 text-xs text-slate-500">Kada se drugi vozač identifikuje, podrazumevani vozač gubi pravo praćenja ovog vozila u vozačkom panelu.</p>
            <div className="flex gap-2">
              <Select inputSize="sm" value={sel} onChange={(e) => setSel(e.target.value)}>
                <option value="">— izaberite vozača —</option>
                {candidates.map((e) => <option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>)}
              </Select>
              <Button size="sm" variant="primary" disabled={!sel} onClick={() => { onIdentify(v.id, sel, 'rfid'); toast.success('Vozač identifikovan', `${lk.empName(sel)} je sada aktivni vozač vozila ${v.registration}.`); setSel(''); }}>Identifikuj</Button>
              <Button size="sm" variant="outline" onClick={() => { onIdentify(v.id, v.defaultDriverId, 'default'); toast.info('Vraćen podrazumevani vozač', lk.empName(v.defaultDriverId)); }}>Reset</Button>
            </div>
          </div>
        )}
      </Card>
      <Card>
        <CardHeader title="Statistika po vozačima" subtitle="Poslednjih 8 dana" icon={RouteIcon} />
        <ul className="space-y-2.5">
          {stats.map(([id, s]) => (
            <li key={id} className="flex items-center gap-3">
              <Avatar name={lk.empName(id)} size={30} color="#64748b" />
              <div className="flex-1">
                <div className="text-sm font-medium">{lk.empName(id)}</div>
                <div className="text-xs text-slate-400">{s.trips} vožnji</div>
              </div>
              <div className="text-sm font-semibold">{fmtKm(s.km, 0)}</div>
            </li>
          ))}
          {stats.length === 0 && <li className="text-xs text-slate-400">Nema vožnji.</li>}
        </ul>
      </Card>
    </div>
  );
}

function DriverRow({ label, name, hint }: { label: string; name: string; hint?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
      <Avatar name={name} size={34} />
      <div>
        <div className="text-xs text-slate-400">{label}</div>
        <div className="text-sm font-semibold">{name}</div>
        {hint && <div className="text-xs text-slate-400">{hint}</div>}
      </div>
    </div>
  );
}

function FuelTab({ v, routes, fuelEvents }: { v: Vehicle; routes: ReturnType<typeof useScopedRoutes>; fuelEvents: ReturnType<typeof useScopedFuelEvents> }) {
  const data = useMemo(() => {
    const days: { day: string; avg: number; liters: number; km: number }[] = [];
    for (let i = 7; i >= 0; i--) {
      const d = startOfDay(subDays(new Date(), i));
      const rs = routes.filter((r) => startOfDay(new Date(r.start)).getTime() === d.getTime());
      const km = rs.reduce((s, r) => s + r.distanceKm, 0);
      const l = rs.reduce((s, r) => s + r.fuelUsed, 0);
      days.push({ day: format(d, 'dd.MM.'), avg: km ? Math.round((l / km) * 1000) / 10 : 0, liters: Math.round(l * 10) / 10, km: Math.round(km) });
    }
    return days;
  }, [routes]);
  const totalKm = routes.reduce((s, r) => s + r.distanceKm, 0);
  const totalL = routes.reduce((s, r) => s + r.fuelUsed, 0);
  const avg = totalKm ? (totalL / totalKm) * 100 : 0;
  return (
    <div className="grid gap-5 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader title="Prosečna potrošnja po danu" subtitle={`Normativ ${fmtNum(v.normative, 1)} L/100 km`} icon={Fuel} />
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: -16, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(val: number, n: string) => [n === 'avg' ? `${fmtNum(val, 1)} L/100 km` : val, n === 'avg' ? 'Prosek' : n]} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
              <ReferenceLine y={v.normative} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'Normativ', fill: '#ef4444', fontSize: 10, position: 'insideTopRight' }} />
              <Bar dataKey="avg" fill="#2b7fff" radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card>
        <CardHeader title="Sažetak" icon={Gauge} />
        <KeyValue cols={1} items={[{ label: 'Pređeno', value: fmtKm(totalKm, 0) }, { label: 'Potrošeno', value: fmtL(totalL, 0) }, { label: 'Prosečna potrošnja', value: `${fmtNum(avg, 1)} L/100 km` }, { label: 'Odstupanje od normativa', value: <span className={avg - v.normative > 0.5 ? 'text-red-600' : 'text-emerald-600'}>{fmtSigned(avg - v.normative)} L/100 km</span> }, { label: 'Točenja', value: fuelEvents.filter((f) => f.difference > 0).length }]} />
      </Card>
      <Card className="xl:col-span-3">
        <CardHeader title="Promene nivoa goriva" icon={Fuel} />
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {fuelEvents.slice().reverse().map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-2 text-sm">
              <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg text-white', f.difference > 0 ? 'bg-emerald-500' : 'bg-red-500')}><Fuel size={14} /></span>
              <span className="w-36 text-slate-500">{fmtDateTime(f.timestamp)}</span>
              <span className="flex-1 truncate">{f.address}</span>
              <span className="text-slate-500">{fmtL(f.previousLevel)} → {fmtL(f.newLevel)}</span>
              <b className={f.difference > 0 ? 'text-emerald-600' : 'text-red-600'}>{fmtSigned(f.difference)} L</b>
            </li>
          ))}
          {fuelEvents.length === 0 && <li className="py-4 text-xs text-slate-400">Nema zabeleženih promena.</li>}
        </ul>
      </Card>
    </div>
  );
}

function DocumentsTab({ v }: { v: Vehicle }) {
  const key = `stfleet-docs-${v.id}`;
  const base = [
    { name: `Saobraćajna dozvola – ${v.registration}.pdf`, type: 'Saobraćajna dozvola', date: v.registrationExpiry, size: '412 KB' },
    { name: `Polisa AO – ${v.registration}.pdf`, type: 'Osiguranje', date: new Date(Date.now() - 80 * 86400000).toISOString(), size: '238 KB' },
    { name: `Zapisnik o tehničkom pregledu ${v.year}.pdf`, type: 'Tehnički pregled', date: new Date(Date.now() - 120 * 86400000).toISOString(), size: '1,2 MB' },
    { name: `Servisna knjižica – ${v.make} ${v.model}.pdf`, type: 'Servis', date: new Date(Date.now() - 30 * 86400000).toISOString(), size: '3,4 MB' },
  ];
  const [uploaded, setUploaded] = useState<typeof base>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '[]');
    } catch {
      return [];
    }
  });
  const docs = [...uploaded, ...base];
  const download = async (name: string, type: string) => {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('ST Fleet Solutions – dokument vozila', 20, 24);
    doc.setFontSize(11);
    doc.text(`Vozilo: ${v.registration} (${v.make} ${v.model}, ${v.year})`, 20, 40);
    doc.text(`Vrsta dokumenta: ${type}`, 20, 48);
    doc.text(`VIN: ${v.vin}`, 20, 56);
    doc.save(name.endsWith('.pdf') ? name : `${name}.pdf`);
    toast.success('Dokument preuzet', name);
  };
  return (
    <Card>
      <CardHeader
        title="Dokumenta vozila"
        icon={FileText}
        actions={
          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-sm font-medium text-white hover:bg-brand-700">
            <Upload size={15} /> Otpremi
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const next = [{ name: file.name, type: 'Otpremljeno', date: new Date().toISOString(), size: `${Math.max(1, Math.round(file.size / 1024))} KB` }, ...uploaded];
                setUploaded(next);
                try {
                  localStorage.setItem(key, JSON.stringify(next));
                } catch {
                  /* storage unavailable */
                }
                toast.success('Dokument otpremljen', file.name);
                e.target.value = '';
              }}
            />
          </label>
        }
      />
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {docs.map((d) => (
          <li key={d.name} className="flex items-center gap-3 py-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-500/10"><FileText size={17} /></div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{d.name}</div>
              <div className="text-xs text-slate-400">{d.type} · {fmtDate(d.date)} · {d.size}</div>
            </div>
            {d.type === 'Otpremljeno' && <Badge tone="green" icon={CheckCircle2}>Novo</Badge>}
            <Button size="xs" variant="outline" icon={Download} onClick={() => download(d.name, d.type)}>Preuzmi</Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
