import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, FileType2, SlidersHorizontal, X } from 'lucide-react';
import { Badge, Button, Checkbox, DataTable, Drawer, Field, Input, MenuItem, Popover, Select, type Column } from '@/components/ui';
import { useLookups, useScope } from '@/hooks/useScope';
import { useUi, type RouteFilters } from '@/store/ui';
import { EVENT_META, EVENT_TYPES, ROUTE_TYPE_LABELS, ROUTE_TYPE_TONE } from '@/lib/labels';
import { fmtDateTime, fmtDuration, fmtNum, fmtSigned } from '@/lib/format';
import { activeFilterCount } from '@/lib/routeFilter';
import { exportRows, type ExportColumn, type ExportFormat } from '@/lib/export';
import type { EnrichedRoute } from '@/lib/classification';
import { toast } from '@/store/toast';
import { useDb } from '@/store/db';

export function routeExportColumns(lk: ReturnType<typeof useLookups>): ExportColumn<EnrichedRoute>[] {
  return [
    { key: 'vehicle', label: 'Vozilo', value: (r) => lk.reg(r.vehicleId) },
    { key: 'driver', label: 'Vozač', value: (r) => lk.empName(r.driverId) },
    { key: 'start', label: 'Polazak', value: (r) => fmtDateTime(r.start) },
    { key: 'startAddress', label: 'Početna lokacija', value: (r) => r.startAddress },
    { key: 'end', label: 'Dolazak', value: (r) => fmtDateTime(r.end) },
    { key: 'endAddress', label: 'Odredište', value: (r) => r.endAddress },
    { key: 'durationMin', label: 'Trajanje', value: (r) => fmtDuration(r.durationMin) },
    { key: 'distanceKm', label: 'Pređeno (km)', value: (r) => fmtNum(r.distanceKm, 1) },
    { key: 'maxSpeed', label: 'Maks. brzina (km/h)', value: (r) => r.maxSpeed },
    { key: 'fuelUsed', label: 'Potrošeno (L)', value: (r) => fmtNum(r.fuelUsed, 1) },
    { key: 'avgConsumption', label: 'Prosek (L/100km)', value: (r) => fmtNum(r.avgConsumption, 1) },
    { key: 'normative', label: 'Normativ (L/100km)', value: (r) => fmtNum(r.normative, 1) },
    { key: 'difference', label: 'Razlika (L/100km)', value: (r) => fmtSigned(r.avgConsumption - r.normative) },
    { key: 'type', label: 'Tip vožnje', value: (r) => ROUTE_TYPE_LABELS[r.type] },
    { key: 'eventCount', label: 'Događaji', value: (r) => r.eventCount },
  ];
}

export function ExportMenu({ onExport, label = 'Izvoz', size = 'sm' }: { onExport: (f: ExportFormat) => Promise<void> | void; label?: string; size?: 'xs' | 'sm' }) {
  const [busy, setBusy] = useState(false);
  const run = async (f: ExportFormat, close: () => void) => {
    close();
    setBusy(true);
    try {
      await onExport(f);
    } catch (e) {
      console.error(e);
      toast.error('Izvoz nije uspeo', String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Popover align="right" trigger={({ toggle }) => <Button size={size} variant="outline" icon={Download} loading={busy} onClick={toggle}>{label}</Button>}>
      {(close) => (
        <div className="w-48">
          <MenuItem icon={FileText} onClick={() => run('pdf', close)} hint=".pdf">
            PDF dokument
          </MenuItem>
          <MenuItem icon={FileSpreadsheet} onClick={() => run('xlsx', close)} hint=".xlsx">
            Excel tabela
          </MenuItem>
          <MenuItem icon={FileType2} onClick={() => run('csv', close)} hint=".csv">
            CSV fajl
          </MenuItem>
        </div>
      )}
    </Popover>
  );
}

export function useRouteExport() {
  const lk = useLookups();
  return async (rows: EnrichedRoute[], fmt: ExportFormat, subtitle: string) => {
    const name = await exportRows(rows, routeExportColumns(lk), fmt, { title: 'Izveštaj o kretanju vozila', subtitle, filename: 'istorija-kretanja' });
    toast.success('Izveštaj je preuzet', `${name} · ${rows.length} vožnji`);
  };
}

export function RouteTable({ routes, compact, pageSize, onOpen }: { routes: EnrichedRoute[]; compact?: boolean; pageSize?: number; onOpen?: (id: string) => void }) {
  const lk = useLookups();
  const selectedRouteId = useUi((s) => s.selectedRouteId);
  const selectRoute = useUi((s) => s.selectRoute);
  const cols = useMemo<Column<EnrichedRoute>[]>(() => {
    const all: (Column<EnrichedRoute> & { compact?: boolean })[] = [
      { key: 'vehicle', header: 'Vozilo', compact: true, render: (r) => <span className="font-semibold text-slate-900 dark:text-white">{lk.reg(r.vehicleId)}</span>, sortValue: (r) => lk.reg(r.vehicleId) },
      { key: 'driver', header: 'Vozač', render: (r) => lk.empName(r.driverId), sortValue: (r) => lk.empName(r.driverId) },
      {
        key: 'start',
        header: 'Polazak',
        compact: true,
        render: (r) => (
          <div>
            <div>{fmtDateTime(r.start)}</div>
            {compact && <div className="max-w-[180px] truncate text-[11px] text-slate-400">{r.startAddress} → {r.endAddress}</div>}
          </div>
        ),
        sortValue: (r) => r.start,
      },
      { key: 'startAddress', header: 'Početna lokacija', render: (r) => <span className="block max-w-[200px] truncate" title={r.startAddress}>{r.startGeofence ? <b className="font-medium">{r.startGeofence.name}</b> : r.startAddress}</span>, sortValue: (r) => r.startAddress, hideOnMobile: true },
      { key: 'end', header: 'Dolazak', render: (r) => fmtDateTime(r.end), sortValue: (r) => r.end, hideOnMobile: true },
      { key: 'endAddress', header: 'Odredište', render: (r) => <span className="block max-w-[200px] truncate" title={r.endAddress}>{r.endGeofence ? <b className="font-medium">{r.endGeofence.name}</b> : r.endAddress}</span>, sortValue: (r) => r.endAddress, hideOnMobile: true },
      { key: 'durationMin', header: 'Trajanje', render: (r) => fmtDuration(r.durationMin), sortValue: (r) => r.durationMin, align: 'right' },
      { key: 'distanceKm', header: 'km', compact: true, render: (r) => fmtNum(r.distanceKm, 1), sortValue: (r) => r.distanceKm, align: 'right' },
      { key: 'maxSpeed', header: 'Maks.', render: (r) => <span className={r.maxSpeed > 130 ? 'font-semibold text-red-600' : ''}>{r.maxSpeed}</span>, sortValue: (r) => r.maxSpeed, align: 'right' },
      { key: 'fuelUsed', header: 'Gorivo L', render: (r) => fmtNum(r.fuelUsed, 1), sortValue: (r) => r.fuelUsed, align: 'right' },
      { key: 'avg', header: 'L/100', render: (r) => fmtNum(r.avgConsumption, 1), sortValue: (r) => r.avgConsumption, align: 'right' },
      { key: 'norm', header: 'Norm.', render: (r) => fmtNum(r.normative, 1), sortValue: (r) => r.normative, align: 'right', hideOnMobile: true },
      {
        key: 'diff',
        header: 'Razl.',
        render: (r) => {
          const d = r.avgConsumption - r.normative;
          return <span className={d > 1 ? 'font-semibold text-red-600' : d < -0.5 ? 'text-emerald-600' : ''}>{fmtSigned(d)}</span>;
        },
        sortValue: (r) => r.avgConsumption - r.normative,
        align: 'right',
      },
      { key: 'type', header: 'Tip', compact: true, render: (r) => <Badge tone={ROUTE_TYPE_TONE[r.type]}>{compact ? ROUTE_TYPE_LABELS[r.type].slice(0, 5) + '.' : ROUTE_TYPE_LABELS[r.type]}</Badge>, sortValue: (r) => r.type },
      { key: 'events', header: 'Dog.', compact: true, render: (r) => (r.eventCount ? <Badge tone={r.eventCount > 4 ? 'red' : 'amber'}>{r.eventCount}</Badge> : <span className="text-slate-300">0</span>), sortValue: (r) => r.eventCount, align: 'right' },
    ];
    return compact ? all.filter((c) => c.compact) : all;
  }, [lk, compact]);
  return (
    <DataTable
      rows={routes}
      columns={cols}
      rowKey={(r) => r.id}
      onRowClick={(r) => (onOpen ? onOpen(r.id) : selectRoute(r.id))}
      selectedKey={selectedRouteId}
      initialSort={{ key: 'start', dir: 'desc' }}
      dense
      pageSize={pageSize ?? (compact ? 12 : 15)}
      hideSearch
      className="min-h-0 flex-1"
    />
  );
}

export function AdvancedFilterPanel({ open, onClose, routesCount }: { open: boolean; onClose: () => void; routesCount: number }) {
  const scope = useScope();
  const f = useUi((s) => s.filters);
  const setF = useUi((s) => s.setFilters);
  const reset = useUi((s) => s.resetFilters);
  const geofences = scope.geofences;
  const employees = useDb((s) => s.db.employees);
  const drivers = scope.employees.filter((e) => e.role === 'driver' || e.role === 'fleet_manager' || e.role === 'fleet_admin');
  const homeEmployees = employees.filter((e) => e.homeGeofenceId && scope.employeeIds.has(e.id) && geofences.some((g) => g.id === e.homeGeofenceId));
  const num = (k: keyof RouteFilters, label: string, unit: string) => (
    <Field label={label}>
      <div className="relative">
        <Input type="number" inputSize="sm" min={0} value={f[k] as string} onChange={(e) => setF({ [k]: e.target.value } as Partial<RouteFilters>)} className="pr-12" />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">{unit}</span>
      </div>
    </Field>
  );
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Napredni filteri"
      subtitle={`${routesCount} vožnji odgovara kriterijumima`}
      width="md"
      footer={
        <>
          <Button variant="outline" icon={X} onClick={() => reset()}>
            Resetuj sve
          </Button>
          <Button variant="primary" onClick={onClose}>
            Prikaži {routesCount} vožnji
          </Button>
        </>
      }
    >
      <div className="space-y-5 p-5">
        <Section title="Period i vreme">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Datum od">
              <Input type="date" inputSize="sm" value={f.dateFrom} onChange={(e) => setF({ dateFrom: e.target.value })} />
            </Field>
            <Field label="Datum do">
              <Input type="date" inputSize="sm" value={f.dateTo} onChange={(e) => setF({ dateTo: e.target.value })} />
            </Field>
            <Field label="Vreme od" hint="Polazak posle">
              <Input type="time" inputSize="sm" value={f.timeFrom} onChange={(e) => setF({ timeFrom: e.target.value })} />
            </Field>
            <Field label="Vreme do" hint="Polazak pre">
              <Input type="time" inputSize="sm" value={f.timeTo} onChange={(e) => setF({ timeTo: e.target.value })} />
            </Field>
          </div>
        </Section>
        <Section title="Vozilo, grupa i vozač">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Grupa vozila">
              <Select inputSize="sm" value={f.groupId} onChange={(e) => setF({ groupId: e.target.value })}>
                <option value="">Sve grupe</option>
                {scope.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Vozač">
              <Select inputSize="sm" value={f.driverId} onChange={(e) => setF({ driverId: e.target.value })}>
                <option value="">Svi vozači</option>
                {drivers.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.firstName} {e.lastName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tip vožnje" className="col-span-2">
              <Select inputSize="sm" value={f.routeType} onChange={(e) => setF({ routeType: e.target.value as RouteFilters['routeType'] })}>
                <option value="">Svi tipovi</option>
                <option value="business">Poslovna vožnja</option>
                <option value="private">Privatna vožnja</option>
                <option value="unclassified">Neklasifikovana</option>
              </Select>
            </Field>
          </div>
        </Section>
        <Section title="Lokacije">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Početna lokacija">
              <Input inputSize="sm" placeholder="npr. Bačka Topola" value={f.startQuery} onChange={(e) => setF({ startQuery: e.target.value })} />
            </Field>
            <Field label="Odredište">
              <Input inputSize="sm" placeholder="npr. Novi Sad" value={f.endQuery} onChange={(e) => setF({ endQuery: e.target.value })} />
            </Field>
            <Field label="Specijalna lokacija" className="col-span-2">
              <Select inputSize="sm" value={f.geofenceId} onChange={(e) => setF({ geofenceId: e.target.value })}>
                <option value="">— bez filtera —</option>
                {geofences.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </Field>
            {f.geofenceId && (
              <Field label="Uslov za lokaciju" className="col-span-2">
                <Select inputSize="sm" value={f.geofenceMode} onChange={(e) => setF({ geofenceMode: e.target.value as RouteFilters['geofenceMode'] })}>
                  <option value="through">Ruta prolazi kroz lokaciju</option>
                  <option value="start">Ruta počinje u lokaciji</option>
                  <option value="end">Ruta se završava u lokaciji</option>
                </Select>
              </Field>
            )}
            {scope.can('privateLocations.view') && homeEmployees.length > 0 && (
              <Field label="Boravak u kućnoj lokaciji zaposlenog" className="col-span-2" hint="Vožnje koje su prošle kroz privatnu geozonu zaposlenog">
                <Select inputSize="sm" value={f.homeOfEmployeeId} onChange={(e) => setF({ homeOfEmployeeId: e.target.value })}>
                  <option value="">— bez filtera —</option>
                  {homeEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.firstName} {e.lastName}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
        </Section>
        <Section title="Kilometraža, trajanje i brzina">
          <div className="grid grid-cols-2 gap-3">
            {num('minDistance', 'Min. distanca', 'km')}
            {num('maxDistance', 'Maks. distanca', 'km')}
            {num('minDuration', 'Min. trajanje', 'min')}
            {num('maxDuration', 'Maks. trajanje', 'min')}
            {num('minMaxSpeed', 'Maks. brzina veća od', 'km/h')}
            {num('minAvgSpeed', 'Prosečna brzina veća od', 'km/h')}
            {num('minFuel', 'Min. potrošnja', 'L')}
            {num('maxFuel', 'Maks. potrošnja', 'L')}
          </div>
        </Section>
        <Section title="Događaji u vožnji">
          <div className="grid grid-cols-2 gap-2">
            {EVENT_TYPES.map((t) => (
              <Checkbox
                key={t}
                checked={f.eventTypes.includes(t)}
                onChange={(v) => setF({ eventTypes: v ? [...f.eventTypes, t] : f.eventTypes.filter((x) => x !== t) })}
                label={
                  <span className="flex items-center gap-1.5 text-[13px]">
                    <span className="h-2 w-2 rounded-full" style={{ background: EVENT_META[t].color }} />
                    {EVENT_META[t].label}
                  </span>
                }
              />
            ))}
          </div>
        </Section>
      </div>
    </Drawer>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{title}</div>
      {children}
    </div>
  );
}

export function FilterButton({ onClick }: { onClick: () => void }) {
  const f = useUi((s) => s.filters);
  const n = activeFilterCount(f);
  return (
    <Button size="sm" variant={n ? 'primary' : 'outline'} icon={SlidersHorizontal} onClick={onClick}>
      Filteri{n ? ` (${n})` : ''}
    </Button>
  );
}

export function ActiveFilterChips() {
  const f = useUi((s) => s.filters);
  const setF = useUi((s) => s.setFilters);
  const { geofences, groups, empName } = useLookups();
  const chips: { label: string; clear: () => void }[] = [];
  if (f.timeFrom || f.timeTo) chips.push({ label: `Vreme ${f.timeFrom || '00:00'}–${f.timeTo || '23:59'}`, clear: () => setF({ timeFrom: '', timeTo: '' }) });
  if (f.groupId) chips.push({ label: `Grupa: ${groups.get(f.groupId)?.name}`, clear: () => setF({ groupId: '' }) });
  if (f.driverId) chips.push({ label: `Vozač: ${empName(f.driverId)}`, clear: () => setF({ driverId: '' }) });
  if (f.routeType) chips.push({ label: ROUTE_TYPE_LABELS[f.routeType], clear: () => setF({ routeType: '' }) });
  if (f.geofenceId) chips.push({ label: `${f.geofenceMode === 'start' ? 'Počinje u' : f.geofenceMode === 'end' ? 'Završava u' : 'Kroz'}: ${geofences.get(f.geofenceId)?.name}`, clear: () => setF({ geofenceId: '' }) });
  if (f.homeOfEmployeeId) chips.push({ label: `Kućna lokacija: ${empName(f.homeOfEmployeeId)}`, clear: () => setF({ homeOfEmployeeId: '' }) });
  if (f.eventTypes.length) chips.push({ label: `Događaji: ${f.eventTypes.map((t) => EVENT_META[t].label).join(', ')}`, clear: () => setF({ eventTypes: [] }) });
  if (f.startQuery) chips.push({ label: `Od: ${f.startQuery}`, clear: () => setF({ startQuery: '' }) });
  if (f.endQuery) chips.push({ label: `Do: ${f.endQuery}`, clear: () => setF({ endQuery: '' }) });
  if (f.minDistance || f.maxDistance) chips.push({ label: `Distanca ${f.minDistance || 0}–${f.maxDistance || '∞'} km`, clear: () => setF({ minDistance: '', maxDistance: '' }) });
  if (f.minDuration || f.maxDuration) chips.push({ label: `Trajanje ${f.minDuration || 0}–${f.maxDuration || '∞'} min`, clear: () => setF({ minDuration: '', maxDuration: '' }) });
  if (f.minMaxSpeed) chips.push({ label: `Maks. brzina > ${f.minMaxSpeed} km/h`, clear: () => setF({ minMaxSpeed: '' }) });
  if (f.minAvgSpeed) chips.push({ label: `Prosečna > ${f.minAvgSpeed} km/h`, clear: () => setF({ minAvgSpeed: '' }) });
  if (f.minFuel || f.maxFuel) chips.push({ label: `Gorivo ${f.minFuel || 0}–${f.maxFuel || '∞'} L`, clear: () => setF({ minFuel: '', maxFuel: '' }) });
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map((c) => (
        <span key={c.label} className="inline-flex max-w-full items-center gap-1 rounded-full bg-brand-50 py-0.5 pl-2.5 pr-1 text-[11px] font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-200">
          <span className="truncate">{c.label}</span>
          <button onClick={c.clear} className="rounded-full p-0.5 hover:bg-brand-100 dark:hover:bg-brand-500/30">
            <X size={11} />
          </button>
        </span>
      ))}
    </div>
  );
}
