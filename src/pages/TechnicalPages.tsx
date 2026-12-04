import { useMemo, useState } from 'react';
import { AlertTriangle, Cpu, Info, Link2, ListChecks, Package, ShieldOff, Wifi, WifiOff } from 'lucide-react';
import { Badge, Button, Card, CardHeader, DataTable, PageHeader, StatCard, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope } from '@/hooks/useScope';
import { useLive } from '@/store/live';
import { DeviceDetail, AssignDeviceDialog, DeviceStatusBadge } from '@/components/telemetry/DeviceComponents';
import { DeviceTable } from './admin/DevicesPage';
import { VEHICLE_TYPE_LABELS } from '@/lib/labels';
import { fmtRelative, fmtDateTimeSec } from '@/lib/format';
import type { Vehicle } from '@/types';

export function TechnicalDashboard() {
  const scope = useScope();
  const devices = scope.devices;
  const [selId, setSelId] = useState<string | null>(devices.find((d) => d.vehicleId)?.id ?? null);
  const sel = devices.find((d) => d.id === selId) ?? null;
  const c = useMemo(() => ({ online: devices.filter((d) => d.status === 'online').length, offline: devices.filter((d) => d.status === 'offline').length, warning: devices.filter((d) => d.status === 'warning').length, stock: devices.filter((d) => d.status === 'stock').length }), [devices]);
  return (
    <PageContainer>
      <PageHeader icon={Cpu} title="Tehnički panel" subtitle={`GPS Integrator · ${scope.customers.map((x) => x.name).join(', ')}`} />
      <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-[13px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        <ShieldOff size={18} className="mt-0.5 shrink-0" />
        <div>
          <b>Tehnički pristup bez mape praćenja.</b> Uloga GPS Integrator vidi uređaje, dodele i sirove telemetrijske vrednosti (uključujući koordinate kao brojeve), ali nema pristup operativnoj mapi, istoriji kretanja ni administraciji zaposlenih.
        </div>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Wifi} label="Uređaji online" value={c.online} tone="green" />
        <StatCard icon={WifiOff} label="Offline" value={c.offline} tone="red" hint="Zahteva intervenciju" />
        <StatCard icon={AlertTriangle} label="Upozorenja" value={c.warning} tone="amber" hint="Nizak napon / slab signal" />
        <StatCard icon={Package} label="Na lageru" value={c.stock} tone="slate" hint="Spremno za ugradnju" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card>
          <CardHeader title="Inventar uređaja" subtitle="Izaberite uređaj za prikaz telemetrije" icon={ListChecks} />
          <DeviceTable devices={devices} onOpen={(d) => setSelId(d.id)} selectedId={selId} pageSize={12} />
        </Card>
        <Card padded={false} className="overflow-hidden">
          {sel ? <DeviceDetail device={sel} /> : <div className="p-10 text-center text-sm text-slate-400">Izaberite uređaj</div>}
        </Card>
      </div>
    </PageContainer>
  );
}

export function TechnicalVehiclesPage() {
  const scope = useScope();
  const lk = useLookups();
  const positions = useLive((s) => s.positions);
  const [assignFor, setAssignFor] = useState<Vehicle | null>(null);
  const cols: Column<Vehicle>[] = [
    { key: 'reg', header: 'Registracija', render: (v) => <span className="font-semibold text-slate-900 dark:text-white">{v.registration}</span>, sortValue: (v) => v.registration },
    { key: 'name', header: 'Vozilo', render: (v) => v.name, sortValue: (v) => v.name },
    { key: 'type', header: 'Tip', render: (v) => VEHICLE_TYPE_LABELS[v.type], hideOnMobile: true },
    { key: 'customer', header: 'Klijent', render: (v) => lk.customers.get(v.customerId)?.name, hideOnMobile: true },
    { key: 'dev', header: 'GPS uređaj', render: (v) => { const d = v.gpsDeviceId ? lk.devices.get(v.gpsDeviceId) : null; return d ? <span className="text-xs">{d.model} · <span className="font-mono">{d.imei}</span></span> : <Badge tone="amber">Bez uređaja</Badge>; } },
    { key: 'status', header: 'Status', render: (v) => { const d = v.gpsDeviceId ? lk.devices.get(v.gpsDeviceId) : null; return d ? <DeviceStatusBadge status={d.status} /> : '—'; } },
    { key: 'coords', header: 'Sirove koordinate', render: (v) => { const p = positions[v.id]; return p && p.state !== 'nogps' ? <span className="font-mono text-[11px]">{p.lat.toFixed(6)}, {p.lng.toFixed(6)}</span> : '—'; }, hideOnMobile: true },
    { key: 'last', header: 'Poslednja kom.', render: (v) => { const p = positions[v.id]; return p && p.lastUpdate ? <span title={fmtDateTimeSec(p.lastUpdate)}>{fmtRelative(p.lastUpdate)}</span> : '—'; } },
    { key: 'act', header: '', render: (v) => <Button size="xs" variant="outline" icon={Link2} onClick={(e) => { e.stopPropagation(); setAssignFor(v); }}>{v.gpsDeviceId ? 'Zameni' : 'Dodeli'}</Button>, align: 'right' },
  ];
  return (
    <PageContainer>
      <PageHeader icon={ListChecks} title="Tehnička lista vozila" subtitle="Vozila i njihovi GPS uređaji – bez operativnog praćenja" />
      <div className="mb-4 flex items-center gap-2 text-xs text-slate-500"><Info size={14} /> Koordinate se prikazuju isključivo kao sirove tehničke vrednosti.</div>
      <DataTable rows={scope.vehicles} columns={cols} rowKey={(v) => v.id} searchText={(v) => `${v.registration} ${v.name}`} searchPlaceholder="Registracija ili model…" pageSize={20} />
      <AssignDeviceDialog open={!!assignFor} onClose={() => setAssignFor(null)} vehicle={assignFor} />
    </PageContainer>
  );
}
