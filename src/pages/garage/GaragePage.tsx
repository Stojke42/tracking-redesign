import { useMemo, useState } from 'react';
import { NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarClock, ChevronRight, FileSpreadsheet, KeyRound, Plus, SlidersHorizontal, Warehouse, X } from 'lucide-react';
import { Badge, Button, Card, CardHeader, DataTable, Drawer, PageHeader, Select, StatCard, Tabs, cn, type Column } from '@/components/ui';
import { TireChangesView } from '@/components/garage/TireChanges';
import { ServiceProvidersPage, PROVIDERS_CATEGORY } from './ServiceProvidersPage';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope } from '@/hooks/useScope';
import { useLive } from '@/store/live';
import { CATEGORIES, CATEGORY_BY_ID, GPS_CATEGORY, VEHICLES_CATEGORY } from './garageConfig';
import { InventoryList, ValidityCell } from '@/components/forms/InventoryComponents';
import { TireSetsView, TiresList } from '@/components/forms/TireComponents';
import { CostStats, FuelTransactionsPanel, GpsModelChart, TollPassesPanel, hasCostStats } from '@/components/garage/GarageStats';
import { VehicleFormModal } from '@/components/forms/VehicleForm';
import { DeviceImportModal, VehicleImportModal } from '@/components/forms/ImportDialogs';
import { VehicleFilterPanel, usePersistentFilter } from '@/components/garage/VehicleFilterPanel';
import { EMPTY_FILTER, activeFilters, buildFacts, matchesFilter, type VehicleFilter } from '@/lib/vehicleFilter';
import { useDb } from '@/store/db';
import { DeviceTable } from '../admin/DevicesPage';
import { DeviceDetail } from '@/components/telemetry/DeviceComponents';
import { VehicleStatusBadge } from '@/components/tracking/VehicleTree';
import { VEHICLE_TYPE_ICONS, VEHICLE_TYPE_LABELS } from '@/lib/labels';
import { fmtKm, fmtNum } from '@/lib/format';
import type { InventoryCategory, Vehicle } from '@/types';
import { vehiclePhotoFrom } from '@/components/media/Photos';
import { vehicleGroupIds } from '@/lib/scope';

export function GaragePage() {
  const { category } = useParams();
  const scope = useScope();
  const nav = useNavigate();
  const navItems = [VEHICLES_CATEGORY, ...CATEGORIES, PROVIDERS_CATEGORY, ...(scope.can('devices.view') ? [GPS_CATEGORY] : [])];
  const providers = useDb((s) => s.db.serviceProviders);
  const counts = useMemo(() => {
    const c: Record<string, number> = { vehicles: scope.vehicles.length, gps: scope.devices.length, service_providers: providers.filter((p) => scope.customerIds.has(p.customerId)).length };
    for (const i of scope.inventory) c[i.category] = (c[i.category] ?? 0) + 1;
    return c;
  }, [scope, providers]);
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
        {!category ? <GarageOverview counts={counts} /> : category === 'vehicles' ? <VehiclesList /> : category === 'gps' ? <GpsList /> : category === PROVIDERS_CATEGORY.id ? <ServiceProvidersPage /> : CATEGORY_BY_ID[category as InventoryCategory] ? <CategoryPage id={category as InventoryCategory} /> : <GarageOverview counts={counts} />}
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

function TireSetsPage() {
  const cfg = CATEGORY_BY_ID.tire_sets;
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'changes' ? 'changes' : 'sets';
  return (
    <PageContainer>
      <PageHeader icon={cfg.icon} title={cfg.label} subtitle={tab === 'changes' ? 'Zamena guma – gde, koji komplet za koji, kada; obaveštavanje zaduženog zaposlenog' : cfg.description} breadcrumb="Garaža" />
      <Tabs
        className="mb-5"
        value={tab}
        onChange={(t) => setParams(t === 'changes' ? { tab: 'changes' } : {}, { replace: true })}
        tabs={[{ id: 'sets', label: 'Kompleti' }, { id: 'changes', label: 'Zamena guma' }]}
      />
      {tab === 'sets' ? (
        <>
          <CostStats key="tire_sets" category="tire_sets" />
          <TireSetsView />
        </>
      ) : (
        <TireChangesView />
      )}
    </PageContainer>
  );
}

function CategoryPage({ id }: { id: InventoryCategory }) {
  const cfg = CATEGORY_BY_ID[id];
  if (id === 'tire_sets') return <TireSetsPage />;
  return (
    <PageContainer>
      <PageHeader icon={cfg.icon} title={cfg.label} subtitle={cfg.description} breadcrumb="Garaža" />
      {id === 'toll_tags' && <TollPassesPanel />}
      {id === 'fuel_cards' && <FuelTransactionsPanel />}
      {hasCostStats(id) && <CostStats key={id} category={id} />}
      {id === 'tires' ? <TiresList /> : <InventoryList category={id} />}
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
  const db = useDb((s) => s.db);
  const [f, setF] = usePersistentFilter();
  const [filterOpen, setFilterOpen] = useState(false);
  const facts = useMemo(() => buildFacts(db, scope.vehicles, positions), [db, scope.vehicles, positions]);
  const photos = useMemo(() => new Map(scope.vehicles.map((v) => [v.id, vehiclePhotoFrom(db.inventory, v.id)])), [db.inventory, scope.vehicles]);
  const photoOf = (id: string) => photos.get(id) ?? null;
  const rows = scope.vehicles.filter((v) => matchesFilter(v, f, facts.get(v.id)!));
  const chips = activeFilters(f, { group: (id) => lk.groups.get(id)?.name ?? id, driver: (id) => lk.empName(id), typeLabel: (t) => VEHICLE_TYPE_LABELS[t] });
  const presets: { label: string; patch: Partial<VehicleFilter> }[] = [
    { label: 'Održavanje kasni', patch: { maintenance: 'overdue' } },
    { label: `Potrebno održavanje (${f.maintDays} d)`, patch: { maintenance: 'needs' } },
    { label: 'Imobilizator aktiviran', patch: { immobilizer: '', immobilizerActive: 'yes' } },
    { label: 'Bez GPS uređaja', patch: { gps: 'no' } },
    { label: 'Istrošene gume', patch: { tireLowTread: true } },
    { label: `Osiguranje ističe (${f.expiryDays} d)`, patch: { equipment: { ...f.equipment, insurance: 'expiring' } } },
    { label: 'Gorivo ispod 20%', patch: { fuelMin: '', fuelMax: '20' } },
  ];
  const presetOn = (p: Partial<VehicleFilter>) => Object.entries(p).every(([k, v]) => (k === 'equipment' ? (v as VehicleFilter['equipment']).insurance === f.equipment.insurance : JSON.stringify(f[k as keyof VehicleFilter]) === JSON.stringify(v)));
  const togglePreset = (p: Partial<VehicleFilter>) => {
    if (!presetOn(p)) return setF({ ...f, ...p });
    const reset = Object.fromEntries(Object.keys(p).map((k) => [k, k === 'equipment' ? { ...f.equipment, insurance: '' } : EMPTY_FILTER[k as keyof VehicleFilter]]));
    setF({ ...f, ...reset });
  };
  const now = Date.now();
  const maintState = (id: string) => {
    const x = facts.get(id);
    if (!x?.openTasks.length) return null;
    const odo = x.live?.odometer ?? 0;
    if (x.openTasks.some((t) => new Date(t.dueDate).getTime() < now || (t.dueMileage !== null && odo >= t.dueMileage))) return 'overdue';
    if (x.openTasks.some((t) => new Date(t.dueDate).getTime() <= now + f.maintDays * 86400000)) return 'soon';
    return 'open';
  };
  const cols: Column<Vehicle>[] = [
    {
      key: 'reg',
      header: 'Vozilo',
      render: (v) => {
        const I = VEHICLE_TYPE_ICONS[v.type];
        return (
          <div className="flex items-center gap-2.5">
            {photoOf(v.id) ? <img src={photoOf(v.id)!} alt="" className="h-8 w-11 shrink-0 rounded-lg object-cover ring-1 ring-secondary" /> : <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800"><I size={16} /></div>}
            <div>
              <div className="font-semibold text-primary">{v.registration}</div>
              <div className="text-xs text-slate-400">{v.name} · {v.year} · {VEHICLE_TYPE_LABELS[v.type]}</div>
            </div>
          </div>
        );
      },
      sortValue: (v) => v.registration,
    },
    {
      key: 'group',
      header: 'Grupa',
      render: (v) => {
        const gs = vehicleGroupIds(v).filter((g) => scope.groupIds.has(g)).map((g) => lk.groups.get(g)!).filter(Boolean);
        return (
          <span className="flex flex-col gap-0.5">
            {gs.map((g) => <span key={g.id} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-xs" style={{ background: g.color }} />{g.name}</span>)}
            {scope.sharedVehicleIds.has(v.id) && <span className="text-xs text-violet-700 dark:text-violet-300">deljeno · {lk.customers.get(v.customerId)?.name}</span>}
            {!scope.sharedVehicleIds.has(v.id) && (v.sharedGroupIds ?? []).some((g) => lk.groups.get(g)?.customerId !== v.customerId) && <span className="text-xs text-tertiary">deljeno sa drugom kompanijom</span>}
          </span>
        );
      },
      sortValue: (v) => lk.groups.get(v.groupId)?.name,
    },
    { key: 'driver', header: 'Vozač', render: (v) => lk.empName(v.defaultDriverId), hideOnMobile: true },
    { key: 'odo', header: 'Kilometraža', render: (v) => fmtKm(positions[v.id]?.odometer ?? v.odometer, 0), sortValue: (v) => v.odometer, align: 'right' },
    { key: 'norm', header: 'Normativ', render: (v) => `${fmtNum(v.normative, 1)} L/100`, sortValue: (v) => v.normative, align: 'right', hideOnMobile: true },
    {
      key: 'gps',
      header: 'GPS',
      render: (v) => {
        const d = facts.get(v.id)?.device;
        return (
          <div className="flex flex-wrap items-center gap-1">
            {d ? <Badge tone="green">Ugrađen</Badge> : <Badge tone="amber">Nema</Badge>}
            {v.immobilizer && <Badge tone={v.immobilizerActive ? 'red' : v.immobilizerPending ? 'amber' : 'slate'} icon={KeyRound}>{v.immobilizerActive ? 'Blokiran' : v.immobilizerPending ? 'Blokada čeka' : 'Imob.'}</Badge>}
          </div>
        );
      },
      sortValue: (v) => (v.gpsDeviceId ? 1 : 0),
    },
    {
      key: 'maint',
      header: 'Održavanje',
      render: (v) => {
        const m = maintState(v.id);
        return m === 'overdue' ? <Badge tone="red" dot>Kasni</Badge> : m === 'soon' ? <Badge tone="amber" dot>Uskoro</Badge> : m === 'open' ? <Badge tone="slate" dot>Zakazano</Badge> : <span className="text-slate-300">—</span>;
      },
      sortValue: (v) => { const m = maintState(v.id); return m ? { overdue: 0, soon: 1, open: 2 }[m] : 3; },
      hideOnMobile: true,
    },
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
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs font-semibold text-tertiary">Brzi filteri:</span>
        {presets.map((p) => {
          const on = presetOn(p.patch);
          return (
            <button
              key={p.label}
              type="button"
              aria-pressed={on}
              onClick={() => togglePreset(p.patch)}
              className={cn('rounded-full px-3 py-1 text-xs font-semibold ring-1 transition outline-brand ring-inset focus-visible:outline-2', on ? 'bg-brand-solid text-white ring-transparent' : 'bg-primary text-secondary ring-primary hover:bg-primary_hover')}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      {chips.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-lg bg-secondary/60 px-3 py-2">
          <span className="mr-1 text-xs font-semibold text-secondary">{rows.length} od {scope.vehicles.length} vozila ·</span>
          {chips.map((c) => (
            <button key={c.key} type="button" onClick={() => setF({ ...f, ...c.clear })} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-xs font-medium text-secondary ring-1 ring-primary ring-inset hover:bg-primary_hover" aria-label={`Ukloni filter: ${c.label}`}>
              {c.label}
              <X size={12} aria-hidden />
            </button>
          ))}
          <button type="button" onClick={() => setF({ ...EMPTY_FILTER, maintDays: f.maintDays, expiryDays: f.expiryDays })} className="ml-1 text-xs font-semibold text-brand-secondary hover:underline">Poništi sve</button>
        </div>
      )}
      <DataTable
        rows={rows}
        columns={cols}
        rowKey={(v) => v.id}
        onRowClick={(v) => nav(`/garage/vehicles/${v.id}`)}
        searchText={(v) => {
          const d = facts.get(v.id)?.device;
          return `${v.registration} ${v.name} ${v.vin} ${lk.empName(v.defaultDriverId)} ${d?.imei ?? ''} ${d?.simNumber ?? ''} ${(d?.simNumber ?? '').replace(/\D/g, '')}`;
        }}
        searchPlaceholder="Registracija, model, VIN, vozač, IMEI, SIM…"
        toolbar={
          <Button size="sm" variant={chips.length ? 'primary' : 'outline'} icon={SlidersHorizontal} onClick={() => setFilterOpen(true)}>
            Napredni filter{chips.length ? ` (${chips.length})` : ''}
          </Button>
        }
        empty={chips.length ? <div className="py-8 text-center text-sm text-tertiary">Nijedno vozilo ne odgovara filteru.</div> : undefined}
      />
      <VehicleFilterPanel open={filterOpen} onClose={() => setFilterOpen(false)} value={f} onChange={setF} resultCount={rows.length} total={scope.vehicles.length} groups={scope.groups} employees={scope.employees} devices={scope.devices} />
      <VehicleFormModal open={create} onClose={() => setCreate(false)} onSaved={(v) => nav(`/garage/vehicles/${v.id}`)} />
      <VehicleImportModal open={importing} onClose={() => setImporting(false)} defaultGroupId={f.groups[0]} />
    </PageContainer>
  );
}
