import { useMemo, useState } from 'react';
import { Cpu, FileSpreadsheet, Package, Plus, Wifi, WifiOff, AlertTriangle } from 'lucide-react';
import { Button, DataTable, Drawer, Field, Input, Modal, Select, StatCard, PageHeader, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope } from '@/hooks/useScope';
import { useLive } from '@/store/live';
import { useDb } from '@/store/db';
import { DeviceDetail, DeviceStatusBadge } from '@/components/telemetry/DeviceComponents';
import { GpsModelChart } from '@/components/garage/GarageStats';
import { DeviceImportModal } from '@/components/forms/ImportDialogs';
import { fmtRelative, uid } from '@/lib/format';
import { toast } from '@/store/toast';
import type { GpsDevice } from '@/types';

export function DeviceTable({ devices, onOpen, selectedId, pageSize = 15 }: { devices: GpsDevice[]; onOpen: (d: GpsDevice) => void; selectedId?: string | null; pageSize?: number }) {
  const lk = useLookups();
  const positions = useLive((s) => s.positions);
  const [status, setStatus] = useState('');
  const rows = devices.filter((d) => !status || d.status === status);
  const cols: Column<GpsDevice>[] = [
    { key: 'model', header: 'Model', render: (d) => <span className="font-semibold text-primary">{d.model}</span>, sortValue: (d) => d.model },
    { key: 'imei', header: 'IMEI', render: (d) => <span className="font-mono text-xs">{d.imei}</span>, sortValue: (d) => d.imei },
    { key: 'serial', header: 'Serijski br.', render: (d) => <span className="font-mono text-xs">{d.serial}</span>, hideOnMobile: true },
    { key: 'customer', header: 'Klijent', render: (d) => lk.customers.get(d.customerId)?.name, sortValue: (d) => lk.customers.get(d.customerId)?.name, hideOnMobile: true },
    { key: 'vehicle', header: 'Vozilo', render: (d) => (d.vehicleId ? <b className="font-semibold">{lk.reg(d.vehicleId)}</b> : <span className="text-slate-400">— lager —</span>), sortValue: (d) => (d.vehicleId ? lk.reg(d.vehicleId) : 'zzz') },
    { key: 'last', header: 'Poslednja kom.', render: (d) => (d.vehicleId && positions[d.vehicleId] ? fmtRelative(positions[d.vehicleId].lastUpdate) : '—'), sortValue: (d) => (d.vehicleId ? positions[d.vehicleId]?.lastUpdate ?? 0 : 0) },
    { key: 'status', header: 'Status', render: (d) => <DeviceStatusBadge status={d.status} />, sortValue: (d) => d.status },
    { key: 'fw', header: 'Firmware', render: (d) => <span className="font-mono text-xs">{d.firmware}</span>, hideOnMobile: true },
    { key: 'volt', header: 'Napon', render: (d) => (d.vehicleId && positions[d.vehicleId]?.extVoltage ? `${positions[d.vehicleId].extVoltage.toFixed(1)} V` : '—'), align: 'right', hideOnMobile: true },
    { key: 'gps', header: 'GPS', render: (d) => (d.vehicleId && positions[d.vehicleId] ? `${positions[d.vehicleId].satellites} sat.` : '—'), align: 'right', hideOnMobile: true },
    { key: 'gsm', header: 'GSM', render: (d) => (d.vehicleId && positions[d.vehicleId] ? `${positions[d.vehicleId].gsm}/5` : '—'), align: 'right', hideOnMobile: true },
  ];
  return (
    <DataTable
      rows={rows}
      columns={cols}
      rowKey={(d) => d.id}
      onRowClick={onOpen}
      selectedKey={selectedId}
      searchText={(d) => `${d.model} ${d.imei} ${d.serial} ${d.vehicleId ? lk.reg(d.vehicleId) : ''}`}
      searchPlaceholder="Model, IMEI, serijski broj, vozilo…"
      pageSize={pageSize}
      dense
      toolbar={
        <Select inputSize="sm" value={status} onChange={(e) => setStatus(e.target.value)} className="w-44!">
          <option value="">Svi statusi</option>
          <option value="online">Online</option>
          <option value="offline">Offline</option>
          <option value="warning">Upozorenje</option>
          <option value="stock">Na lageru</option>
          <option value="faulty">U kvaru</option>
        </Select>
      }
    />
  );
}

export function DevicesPage() {
  const scope = useScope();
  const [openId, setOpenId] = useState<string | null>(null);
  const [create, setCreate] = useState(false);
  const [importing, setImporting] = useState(false);
  const devices = scope.devices;
  const open = devices.find((d) => d.id === openId) ?? null;
  const c = useMemo(() => ({ online: devices.filter((d) => d.status === 'online').length, offline: devices.filter((d) => d.status === 'offline').length, warning: devices.filter((d) => d.status === 'warning' || d.status === 'faulty').length, stock: devices.filter((d) => d.status === 'stock').length }), [devices]);
  return (
    <PageContainer>
      <PageHeader
        icon={Cpu}
        title="GPS uređaji"
        subtitle="Inventar uređaja, dodele vozilima i tehnička telemetrija"
        actions={
          scope.can('devices.manage') && (
            <>
              <Button variant="outline" icon={FileSpreadsheet} onClick={() => setImporting(true)}>Uvoz iz tabele</Button>
              <Button variant="primary" icon={Plus} onClick={() => setCreate(true)}>Novi uređaj</Button>
            </>
          )
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Wifi} label="Online" value={c.online} tone="green" />
        <StatCard icon={WifiOff} label="Offline" value={c.offline} tone="red" />
        <StatCard icon={AlertTriangle} label="Upozorenje / u kvaru" value={c.warning} tone="amber" />
        <StatCard icon={Package} label="Na lageru" value={c.stock} tone="slate" />
      </div>
      <GpsModelChart />
      <DeviceTable devices={devices} onOpen={(d) => setOpenId(d.id)} selectedId={openId} />
      <Drawer open={!!open} onClose={() => setOpenId(null)} title="Detalji GPS uređaja" subtitle={open?.imei} width="lg">
        {open && <DeviceDetail device={open} />}
      </Drawer>
      <NewDeviceModal open={create} onClose={() => setCreate(false)} />
      <DeviceImportModal open={importing} onClose={() => setImporting(false)} />
    </PageContainer>
  );
}

function NewDeviceModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const scope = useScope();
  const upsert = useDb((s) => s.upsert);
  const [f, setF] = useState({ model: 'Teltonika FMC130', imei: '', serial: '', firmware: '03.29.01.Rev.02', customerId: scope.customers[0]?.id ?? '', simNumber: '', simOperator: 'mts' });
  const valid = /^\d{15}$/.test(f.imei) && f.customerId;
  const save = () => {
    const supports = f.model.includes('FMB920') || f.model.includes('GV300') ? ['coords', 'speed', 'ignition', 'extVoltage', 'battery', 'gsm', 'satellites', 'odometer', 'din', 'dout'] : ['coords', 'speed', 'ignition', 'extVoltage', 'battery', 'gsm', 'satellites', 'odometer', 'din', 'dout', 'rpm', 'fuel'];
    const d: GpsDevice = { id: uid('d'), customerId: f.customerId, model: f.model, imei: f.imei, serial: f.serial || `SN${f.imei.slice(-8)}`, firmware: f.firmware, vehicleId: null, simNumber: f.simNumber, simOperator: f.simOperator, installedAt: null, status: 'stock', supports, primary: true, notes: '' };
    if (upsert('gpsDevices', d, 'devices.manage', `Dodat novi GPS uređaj ${d.model} (IMEI ${d.imei})`)) {
      toast.success('Uređaj dodat na lager', `IMEI ${d.imei}`);
      onClose();
    }
  };
  return (
    <Modal open={open} onClose={onClose} icon={Cpu} title="Novi GPS uređaj" footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" disabled={!valid} onClick={save}>Sačuvaj</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Model" className="col-span-2">
          <Select value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })}>
            {['Teltonika FMB920', 'Teltonika FMC130', 'Teltonika FMC650', 'Ruptela FM-Eco4+', 'Queclink GV300'].map((m) => <option key={m}>{m}</option>)}
          </Select>
        </Field>
        <Field label="IMEI" required error={f.imei && !/^\d{15}$/.test(f.imei) ? 'IMEI mora imati tačno 15 cifara' : null}>
          <Input value={f.imei} onChange={(e) => setF({ ...f, imei: e.target.value.replace(/\D/g, '').slice(0, 15) })} placeholder="352093081234567" />
        </Field>
        <Field label="Serijski broj"><Input value={f.serial} onChange={(e) => setF({ ...f, serial: e.target.value })} /></Field>
        <Field label="Firmware"><Input value={f.firmware} onChange={(e) => setF({ ...f, firmware: e.target.value })} /></Field>
        <Field label="Klijent" required>
          <Select value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })}>
            {scope.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="SIM broj"><Input value={f.simNumber} onChange={(e) => setF({ ...f, simNumber: e.target.value })} placeholder="+381 64 …" /></Field>
        <Field label="Operater">
          <Select value={f.simOperator} onChange={(e) => setF({ ...f, simOperator: e.target.value })}>{['mts', 'Yettel', 'A1', 'Yettel HU'].map((o) => <option key={o}>{o}</option>)}</Select>
        </Field>
      </div>
    </Modal>
  );
}
