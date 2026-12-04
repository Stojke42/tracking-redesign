import { useMemo, useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, CalendarClock, ChevronRight, Plus, Warehouse } from 'lucide-react';
import { Badge, Button, Card, CardHeader, DataTable, Drawer, PageHeader, Select, StatCard, cn, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope } from '@/hooks/useScope';
import { useLive } from '@/store/live';
import { CATEGORIES, CATEGORY_BY_ID, GPS_CATEGORY, VEHICLES_CATEGORY } from './garageConfig';
import { InventoryList, ValidityCell } from '@/components/forms/InventoryComponents';
import { VehicleFormModal } from '@/components/forms/VehicleForm';
import { DeviceTable } from '../admin/DevicesPage';
import { DeviceDetail } from '@/components/telemetry/DeviceComponents';
import { VehicleStatusBadge } from '@/components/tracking/VehicleTree';
import { VEHICLE_TYPE_ICONS, VEHICLE_TYPE_LABELS } from '@/lib/labels';
import { fmtKm, fmtNum } from '@/lib/format';
import type { InventoryCategory, Vehicle } from '@/types';

export function GaragePage() {
  const { category } = useParams();
  const scope = useScope();
  const nav = useNavigate();
  const navItems = [VEHICLES_CATEGORY, ...CATEGORIES, ...(scope.can('devices.view') ? [GPS_CATEGORY] : [])];
  const counts = useMemo(() => {
    const c: Record<string, number> = { vehicles: scope.vehicles.length, gps: scope.devices.length };
    for (const i of scope.inventory) c[i.category] = (c[i.category] ?? 0) + 1;
    return c;
  }, [scope]);
  return (
    <div className="flex h-full">
      <aside className="thin-scroll hidden w-60 shrink-0 overflow-y-auto border-r border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 lg:block">
        <NavLink to="/garage" end className={({ isActive }) => cn('mb-2 flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold', isActive ? 'bg-navy-800 text-white' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800')}>
          <Warehouse size={16} /> Pregled garaže
        </NavLink>
        <div className="mb-1 px-3 pt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Kategorije</div>
        {navItems.map((c) => (
          <NavLink
            key={c.id}
            to={`/garage/${c.id}`}
            className={({ isActive }) => cn('flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-[13px]', isActive ? 'bg-brand-50 font-semibold text-brand-700 dark:bg-brand-500/10 dark:text-brand-200' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800')}
          >
            <c.icon size={15} style={{ color: c.color }} />
            <span className="flex-1 truncate">{c.label}</span>
            <span className="text-[11px] text-slate-400">{counts[c.id] ?? 0}</span>
          </NavLink>
        ))}
      </aside>
      <div className="min-w-0 flex-1">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-slate-200/80 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900 lg:hidden">
          <Select inputSize="sm" value={category ?? ''} onChange={(e) => nav(e.target.value ? `/garage/${e.target.value}` : '/garage')}>
            <option value="">Pregled garaže</option>
            {navItems.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </div>
        {!category ? <GarageOverview counts={counts} /> : category === 'vehicles' ? <VehiclesList /> : category === 'gps' ? <GpsList /> : CATEGORY_BY_ID[category as InventoryCategory] ? <CategoryPage id={category as InventoryCategory} /> : <GarageOverview counts={counts} />}
      </div>
    </div>
  );
}

function GarageOverview({ counts }: { counts: Record<string, number> }) {
  const scope = useScope();
  const lk = useLookups();
  const nav = useNavigate();
  const now = Date.now();
  const expiring = scope.inventory.filter((i) => i.validUntil && new Date(i.validUntil).getTime() - now < 30 * 86400000).sort((a, b) => (a.validUntil! < b.validUntil! ? -1 : 1));
  const expired = expiring.filter((i) => new Date(i.validUntil!).getTime() < now).length;
  const openDefects = scope.inventory.filter((i) => i.category === 'defects' && i.status !== 'resolved').length;
  const items = [VEHICLES_CATEGORY, ...CATEGORIES, ...(scope.can('devices.view') ? [GPS_CATEGORY] : [])];
  return (
    <PageContainer>
      <PageHeader icon={Warehouse} title="Garaža" subtitle="Upravljanje voznim parkom, opremom i dokumentacijom" />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={VEHICLES_CATEGORY.icon} label="Vozila" value={counts.vehicles} tone="blue" onClick={() => nav('/garage/vehicles')} />
        <StatCard icon={Warehouse} label="Stavke inventara" value={scope.inventory.length} tone="violet" />
        <StatCard icon={CalendarClock} label="Ističe u 30 dana" value={expiring.length - expired} tone="amber" />
        <StatCard icon={AlertTriangle} label="Isteklo / otvoreni kvarovi" value={`${expired} / ${openDefects}`} tone="red" onClick={() => nav('/garage/defects')} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {items.map((c) => (
            <button key={c.id} onClick={() => nav(`/garage/${c.id}`)} className="group flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-soft transition hover:-translate-y-0.5 hover:shadow-panel dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: c.color }}>
                <c.icon size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-white">{c.label}</span>
                  <ChevronRight size={16} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
                </div>
                <div className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{counts[c.id] ?? 0}</div>
                <div className="truncate text-xs text-slate-500">{c.description}</div>
              </div>
            </button>
          ))}
        </div>
        <Card>
          <CardHeader title="Uskoro ističe" subtitle="Polise, oprema i kartice u narednih 30 dana" icon={CalendarClock} />
          <ul className="space-y-2">
            {expiring.slice(0, 12).map((i) => {
              const cfg = CATEGORY_BY_ID[i.category];
              return (
                <li key={i.id}>
                  <button onClick={() => nav(`/garage/${i.category}`)} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: cfg.color }}><cfg.icon size={15} /></div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium">{i.name}</div>
                      <div className="text-[11px] text-slate-400">{lk.reg(i.vehicleId)}</div>
                    </div>
                    <div className="text-right text-xs"><ValidityCell date={i.validUntil} /></div>
                  </button>
                </li>
              );
            })}
            {expiring.length === 0 && <li className="py-6 text-center text-xs text-slate-400">Ništa ne ističe u narednih 30 dana.</li>}
          </ul>
        </Card>
      </div>
    </PageContainer>
  );
}

function CategoryPage({ id }: { id: InventoryCategory }) {
  const cfg = CATEGORY_BY_ID[id];
  return (
    <PageContainer>
      <PageHeader icon={cfg.icon} title={cfg.label} subtitle={cfg.description} breadcrumb="Garaža" />
      <InventoryList category={id} />
    </PageContainer>
  );
}

function GpsList() {
  const scope = useScope();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = scope.devices.find((d) => d.id === openId) ?? null;
  return (
    <PageContainer>
      <PageHeader icon={GPS_CATEGORY.icon} title="GPS uređaji" subtitle="Vidljivo samo ovlašćenim korisnicima" breadcrumb="Garaža" />
      <DeviceTable devices={scope.devices} onOpen={(d) => setOpenId(d.id)} selectedId={openId} />
      <Drawer open={!!open} onClose={() => setOpenId(null)} title="Detalji GPS uređaja" width="lg">{open && <DeviceDetail device={open} />}</Drawer>
    </PageContainer>
  );
}

function VehiclesList() {
  const scope = useScope();
  const lk = useLookups();
  const nav = useNavigate();
  const positions = useLive((s) => s.positions);
  const [create, setCreate] = useState(false);
  const [group, setGroup] = useState('');
  const rows = scope.vehicles.filter((v) => !group || v.groupId === group);
  const cols: Column<Vehicle>[] = [
    {
      key: 'reg',
      header: 'Vozilo',
      render: (v) => {
        const I = VEHICLE_TYPE_ICONS[v.type];
        return (
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800"><I size={16} /></div>
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">{v.registration}</div>
              <div className="text-[11px] text-slate-400">{v.name} · {v.year}</div>
            </div>
          </div>
        );
      },
      sortValue: (v) => v.registration,
    },
    { key: 'type', header: 'Tip', render: (v) => VEHICLE_TYPE_LABELS[v.type], sortValue: (v) => v.type, hideOnMobile: true },
    { key: 'group', header: 'Grupa', render: (v) => <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: lk.groups.get(v.groupId)?.color }} />{lk.groups.get(v.groupId)?.name}</span>, sortValue: (v) => lk.groups.get(v.groupId)?.name },
    { key: 'driver', header: 'Vozač', render: (v) => lk.empName(v.defaultDriverId), hideOnMobile: true },
    { key: 'odo', header: 'Kilometraža', render: (v) => fmtKm(positions[v.id]?.odometer ?? v.odometer, 0), sortValue: (v) => v.odometer, align: 'right' },
    { key: 'norm', header: 'Normativ', render: (v) => `${fmtNum(v.normative, 1)} L/100`, sortValue: (v) => v.normative, align: 'right', hideOnMobile: true },
    { key: 'gps', header: 'GPS', render: (v) => (v.gpsDeviceId ? <Badge tone="green">Ugrađen</Badge> : <Badge tone="amber">Nema</Badge>) },
    { key: 'status', header: 'Status', render: (v) => (v.status === 'inactive' ? <Badge>Neaktivno</Badge> : <VehicleStatusBadge live={positions[v.id]} compact />) },
  ];
  return (
    <PageContainer>
      <PageHeader icon={VEHICLES_CATEGORY.icon} title="Vozila" subtitle={`${scope.vehicles.length} vozila u vašem opsegu`} breadcrumb="Garaža" actions={scope.can('vehicles.edit') && <Button variant="primary" icon={Plus} onClick={() => setCreate(true)}>Novo vozilo</Button>} />
      <DataTable
        rows={rows}
        columns={cols}
        rowKey={(v) => v.id}
        onRowClick={(v) => nav(`/garage/vehicles/${v.id}`)}
        searchText={(v) => `${v.registration} ${v.name} ${v.vin} ${lk.empName(v.defaultDriverId)}`}
        searchPlaceholder="Registracija, model, VIN, vozač…"
        toolbar={
          <Select inputSize="sm" value={group} onChange={(e) => setGroup(e.target.value)} className="!w-48">
            <option value="">Sve grupe</option>
            {scope.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </Select>
        }
      />
      <VehicleFormModal open={create} onClose={() => setCreate(false)} onSaved={(v) => nav(`/garage/vehicles/${v.id}`)} />
    </PageContainer>
  );
}
