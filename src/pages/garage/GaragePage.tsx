import { useMemo, useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, CalendarClock, ChevronRight, FileSpreadsheet, Plus, Warehouse } from 'lucide-react';
import { Badge, Button, Card, CardHeader, DataTable, Drawer, PageHeader, Select, StatCard, cn, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope } from '@/hooks/useScope';
import { useLive } from '@/store/live';
import { CATEGORIES, CATEGORY_BY_ID, GPS_CATEGORY, VEHICLES_CATEGORY } from './garageConfig';
import { InventoryList, ValidityCell } from '@/components/forms/InventoryComponents';
import { TireSetsView, TiresList } from '@/components/forms/TireComponents';
import { CostStats, FuelTransactionsPanel, GpsModelChart, TollPassesPanel, hasCostStats } from '@/components/garage/GarageStats';
import { VehicleFormModal } from '@/components/forms/VehicleForm';
import { DeviceImportModal, VehicleImportModal } from '@/components/forms/ImportDialogs';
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
      <aside aria-label="Kategorije garaže" className="thin-scroll hidden w-60 shrink-0 overflow-y-auto border-r border-secondary bg-primary p-3 lg:block">
        <NavLink to="/garage" end className={({ isActive }) => cn('mb-2 flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-semibold outline-brand focus-visible:outline-2', isActive ? 'bg-active text-secondary_hover' : 'text-secondary hover:bg-primary_hover hover:text-secondary_hover')}>
          {({ isActive }) => <><Warehouse size={16} className={isActive ? 'text-fg-brand-primary' : 'text-fg-quaternary'} aria-hidden /> Pregled garaže</>}
        </NavLink>
        <div className="mb-1 px-3 pt-2 text-xs font-semibold text-quaternary">Kategorije</div>
        {navItems.map((c) => (
          <NavLink
            key={c.id}
            to={`/garage/${c.id}`}
            className={({ isActive }) => cn('flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sm outline-brand focus-visible:outline-2', isActive ? 'bg-active font-semibold text-secondary_hover' : 'text-secondary hover:bg-primary_hover hover:text-secondary_hover')}
          >
            <c.icon size={15} style={{ color: c.color }} aria-hidden />
            <span className="flex-1 truncate">{c.label}</span>
            <span className="text-xs text-quaternary">{counts[c.id] ?? 0}</span>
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
      {/* Categories are listed once, in the side panel; the overview only shows what needs attention. */}
      <div>
        <Card>
          <CardHeader title="Uskoro ističe" subtitle="Polise, oprema i kartice u narednih 30 dana" icon={CalendarClock} />
          <ul className="grid gap-x-6 gap-y-1 lg:grid-cols-2">
            {expiring.slice(0, 16).map((i) => {
              const cfg = CATEGORY_BY_ID[i.category];
              return (
                <li key={i.id}>
                  <button type="button" onClick={() => nav(`/garage/${i.category}`)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-brand hover:bg-primary_hover focus-visible:outline-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: cfg.color }}><cfg.icon size={15} /></div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{i.name}</div>
                      <div className="text-xs text-slate-400">{lk.reg(i.vehicleId)}</div>
                    </div>
                    <div className="text-right text-xs"><ValidityCell date={i.validUntil} /></div>
                  </button>
                </li>
              );
            })}
            {expiring.length === 0 && <li className="py-6 text-center text-sm text-tertiary lg:col-span-2">Ništa ne ističe u narednih 30 dana.</li>}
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
      {id === 'toll_tags' && <TollPassesPanel />}
      {id === 'fuel_cards' && <FuelTransactionsPanel />}
      {hasCostStats(id) && <CostStats key={id} category={id} />}
      {id === 'tires' ? <TiresList /> : id === 'tire_sets' ? <TireSetsView /> : <InventoryList category={id} />}
    </PageContainer>
  );
}

function GpsList() {
  const scope = useScope();
  const [openId, setOpenId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const open = scope.devices.find((d) => d.id === openId) ?? null;
  return (
    <PageContainer>
      <PageHeader icon={GPS_CATEGORY.icon} title="GPS uređaji" subtitle="Vidljivo samo ovlašćenim korisnicima" breadcrumb="Garaža" actions={scope.can('devices.manage') && <Button variant="outline" icon={FileSpreadsheet} onClick={() => setImporting(true)}>Uvoz iz tabele</Button>} />
      <DeviceImportModal open={importing} onClose={() => setImporting(false)} />
      <GpsModelChart />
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
  const [importing, setImporting] = useState(false);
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
              <div className="font-semibold text-primary">{v.registration}</div>
              <div className="text-xs text-slate-400">{v.name} · {v.year}</div>
            </div>
          </div>
        );
      },
      sortValue: (v) => v.registration,
    },
    { key: 'type', header: 'Tip', render: (v) => VEHICLE_TYPE_LABELS[v.type], sortValue: (v) => v.type, hideOnMobile: true },
    { key: 'group', header: 'Grupa', render: (v) => <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-xs" style={{ background: lk.groups.get(v.groupId)?.color }} />{lk.groups.get(v.groupId)?.name}</span>, sortValue: (v) => lk.groups.get(v.groupId)?.name },
    { key: 'driver', header: 'Vozač', render: (v) => lk.empName(v.defaultDriverId), hideOnMobile: true },
    { key: 'odo', header: 'Kilometraža', render: (v) => fmtKm(positions[v.id]?.odometer ?? v.odometer, 0), sortValue: (v) => v.odometer, align: 'right' },
    { key: 'norm', header: 'Normativ', render: (v) => `${fmtNum(v.normative, 1)} L/100`, sortValue: (v) => v.normative, align: 'right', hideOnMobile: true },
    { key: 'gps', header: 'GPS', render: (v) => (v.gpsDeviceId ? <Badge tone="green">Ugrađen</Badge> : <Badge tone="amber">Nema</Badge>) },
    { key: 'status', header: 'Status', render: (v) => (v.status === 'inactive' ? <Badge>Neaktivno</Badge> : <VehicleStatusBadge live={positions[v.id]} compact />) },
  ];
  return (
    <PageContainer>
      <PageHeader icon={VEHICLES_CATEGORY.icon} title="Vozila" subtitle={`${scope.vehicles.length} vozila u vašem opsegu`} breadcrumb="Garaža" actions={
          scope.can('vehicles.edit') && (
            <>
              <Button variant="outline" icon={FileSpreadsheet} onClick={() => setImporting(true)}>Uvoz iz tabele</Button>
              <Button variant="primary" icon={Plus} onClick={() => setCreate(true)}>Novo vozilo</Button>
            </>
          )
        }
      />
      <DataTable
        rows={rows}
        columns={cols}
        rowKey={(v) => v.id}
        onRowClick={(v) => nav(`/garage/vehicles/${v.id}`)}
        searchText={(v) => `${v.registration} ${v.name} ${v.vin} ${lk.empName(v.defaultDriverId)}`}
        searchPlaceholder="Registracija, model, VIN, vozač…"
        toolbar={
          <Select inputSize="sm" value={group} onChange={(e) => setGroup(e.target.value)} className="w-48!">
            <option value="">Sve grupe</option>
            {scope.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </Select>
        }
      />
      <VehicleFormModal open={create} onClose={() => setCreate(false)} onSaved={(v) => nav(`/garage/vehicles/${v.id}`)} />
      <VehicleImportModal open={importing} onClose={() => setImporting(false)} defaultGroupId={group || undefined} />
    </PageContainer>
  );
}
