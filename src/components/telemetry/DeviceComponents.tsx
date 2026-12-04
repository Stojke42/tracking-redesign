import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, Cpu, Link2, Loader2, RefreshCw, Unlink, XCircle } from 'lucide-react';
import { Badge, Button, Field, KeyValue, Modal, Select, Tabs, cn } from '@/components/ui';
import { useDb } from '@/store/db';
import { useLookups, useScope } from '@/hooks/useScope';
import { confirmDialog, toast } from '@/store/toast';
import { DEVICE_STATUS } from '@/lib/labels';
import { fmtDate, fmtDateTime, fmtDateTimeSec } from '@/lib/format';
import { TelemetryPanel } from './TelemetryPanel';
import type { GpsDevice, Vehicle } from '@/types';

export function DeviceStatusBadge({ status }: { status: GpsDevice['status'] }) {
  const m = DEVICE_STATUS[status];
  return (
    <Badge tone={m.tone} dot>
      {m.label}
    </Badge>
  );
}

/** Assign / replace dialog. Mode "device": choose vehicle for device. Mode "vehicle": choose device for vehicle. */
export function AssignDeviceDialog({ open, onClose, device, vehicle }: { open: boolean; onClose: () => void; device?: GpsDevice | null; vehicle?: Vehicle | null }) {
  const scope = useScope();
  const db = useDb((s) => s.db);
  const assign = useDb((s) => s.assignDevice);
  const lk = useLookups();
  const [target, setTarget] = useState('');
  useEffect(() => setTarget(''), [open]);
  const customerId = device?.customerId ?? vehicle?.customerId;
  const vehicleOptions = db.vehicles.filter((v) => v.customerId === customerId && scope.vehicleIds.has(v.id));
  const deviceOptions = scope.devices.filter((d) => d.customerId === customerId && d.id !== vehicle?.gpsDeviceId).sort((a, b) => Number(!!a.vehicleId) - Number(!!b.vehicleId));
  const doAssign = async () => {
    const devId = device ? device.id : target;
    const vehId = device ? target : vehicle!.id;
    if (!devId || !vehId) return;
    const dev = db.gpsDevices.find((d) => d.id === devId)!;
    const veh = db.vehicles.find((v) => v.id === vehId)!;
    const warnings: string[] = [];
    if (veh.gpsDeviceId && veh.gpsDeviceId !== devId) {
      const old = db.gpsDevices.find((d) => d.id === veh.gpsDeviceId);
      warnings.push(`Vozilo ${veh.registration} već ima primarni uređaj ${old?.model} (IMEI ${old?.imei}). Postojeći uređaj biće uklonjen i vraćen na lager.`);
    }
    if (dev.vehicleId && dev.vehicleId !== vehId) warnings.push(`Uređaj je trenutno ugrađen u vozilo ${lk.reg(dev.vehicleId)} – biće uklonjen sa tog vozila.`);
    if (warnings.length) {
      const ok = await confirmDialog({ title: 'Zameniti GPS uređaj?', description: warnings.join(' '), confirmLabel: 'Potvrdi zamenu', tone: 'primary' });
      if (!ok) return;
    }
    if (assign(devId, vehId)) {
      toast.success('GPS uređaj dodeljen', `${dev.model} (IMEI ${dev.imei}) → ${veh.registration}`);
      onClose();
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={Link2}
      title={device ? 'Dodela uređaja vozilu' : `GPS uređaj za vozilo ${vehicle?.registration}`}
      subtitle="Jedan uređaj može biti dodeljen samo jednom vozilu; vozilo ima jedan primarni uređaj."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Otkaži
          </Button>
          <Button variant="primary" icon={Link2} disabled={!target} onClick={doAssign}>
            Dodeli
          </Button>
        </>
      }
    >
      {device ? (
        <Field label="Vozilo" required>
          <Select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">— izaberite vozilo —</option>
            {vehicleOptions.map((v) => {
              const cur = v.gpsDeviceId ? db.gpsDevices.find((d) => d.id === v.gpsDeviceId) : null;
              return (
                <option key={v.id} value={v.id} disabled={v.id === device.vehicleId}>
                  {v.registration} – {v.name} {cur ? `(ima uređaj ${cur.imei.slice(-6)})` : '(bez uređaja)'}
                </option>
              );
            })}
          </Select>
        </Field>
      ) : (
        <Field label="GPS uređaj" required>
          <Select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">— izaberite uređaj —</option>
            {deviceOptions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.model} · IMEI {d.imei} {d.vehicleId ? `(na vozilu ${lk.reg(d.vehicleId)})` : '(na lageru)'}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </Modal>
  );
}

const STEPS = ['Slanje SMS/GPRS ping komande', 'Uspostavljanje TCP sesije', 'Provera GPS fiksa', 'Prijem AVL paketa', 'Validacija I/O parametara'];

export function CommunicationTest({ device, open, onClose }: { device: GpsDevice; open: boolean; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const log = useDb((s) => s.log);
  const failAt = device.status === 'offline' ? 1 : -1;
  useEffect(() => {
    if (!open) return;
    setStep(0);
    let i = 0;
    const t = setInterval(() => {
      i++;
      setStep(i);
      if (i >= STEPS.length || i === failAt + 1) {
        clearInterval(t);
        log('gps_device', device.id, failAt >= 0 ? 'Test komunikacije – NEUSPEŠAN (uređaj ne odgovara)' : 'Test komunikacije – uspešan', device.customerId);
      }
    }, 650);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, device.id]);
  const done = step >= STEPS.length || (failAt >= 0 && step > failAt);
  return (
    <Modal open={open} onClose={onClose} icon={RefreshCw} title="Test komunikacije uređaja" subtitle={`${device.model} · IMEI ${device.imei}`} size="sm" footer={<Button onClick={onClose} variant={done ? 'primary' : 'outline'}>{done ? 'Zatvori' : 'Prekini'}</Button>}>
      <ul className="space-y-2.5">
        {STEPS.map((s, i) => {
          const state = failAt >= 0 && i === failAt && step > i ? 'fail' : step > i ? 'ok' : step === i && !done ? 'run' : 'wait';
          return (
            <li key={s} className="flex items-center gap-2.5 text-sm">
              {state === 'ok' && <CheckCircle2 size={17} className="text-emerald-500" />}
              {state === 'fail' && <XCircle size={17} className="text-red-500" />}
              {state === 'run' && <Loader2 size={17} className="animate-spin text-brand-500" />}
              {state === 'wait' && <Circle size={17} className="text-slate-300" />}
              <span className={cn(state === 'wait' && 'text-slate-400', state === 'fail' && 'font-medium text-red-600')}>{s}</span>
            </li>
          );
        })}
      </ul>
      {done && (
        <div className={cn('mt-4 rounded-xl p-3 text-sm', failAt >= 0 ? 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300')}>
          {failAt >= 0 ? 'Uređaj ne odgovara. Proverite napajanje, SIM karticu i GSM pokrivenost.' : `Komunikacija je ispravna. Primljen paket u ${fmtDateTimeSec(Date.now())}.`}
        </div>
      )}
    </Modal>
  );
}

export function DeviceDetail({ device }: { device: GpsDevice }) {
  const scope = useScope();
  const lk = useLookups();
  const activity = useDb((s) => s.db.activityLog);
  const assign = useDb((s) => s.assignDevice);
  const [tab, setTab] = useState<'telemetry' | 'info' | 'log'>('telemetry');
  const [assignOpen, setAssignOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const vehicle = device.vehicleId ? lk.vehicles.get(device.vehicleId) ?? null : null;
  const canManage = scope.can('devices.manage');
  const packets = useMemo(() => {
    if (!vehicle || device.status === 'stock') return [];
    const now = Date.now();
    return Array.from({ length: 12 }, (_, i) => ({ t: now - i * (device.status === 'offline' ? 3600_000 : 30_000) - (device.status === 'offline' ? 4 * 3600_000 : 0), codec: 'Codec 8E', size: 74 + ((i * 13) % 40), io: 9 + (i % 6) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device.id, device.status]);
  const log = activity.filter((a) => a.entityId === device.id || (vehicle && a.entityId === vehicle.id && a.action.includes('GPS')));
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-5 dark:border-slate-800">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-navy-700 to-navy-900 text-white">
          <Cpu size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-base font-semibold text-slate-900 dark:text-white">{device.model}</span>
            <DeviceStatusBadge status={device.status} />
          </div>
          <div className="font-mono text-xs text-slate-500">IMEI {device.imei}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={RefreshCw} onClick={() => setTestOpen(true)} disabled={!vehicle}>
            Test komunikacije
          </Button>
          {canManage && (
            <Button size="sm" variant="primary" icon={Link2} onClick={() => setAssignOpen(true)}>
              {vehicle ? 'Premesti / zameni' : 'Dodeli vozilu'}
            </Button>
          )}
          {canManage && vehicle && (
            <Button
              size="sm"
              variant="ghost"
              icon={Unlink}
              onClick={async () => {
                if (await confirmDialog({ title: 'Ukloniti uređaj sa vozila?', description: `Vozilo ${vehicle.registration} ostaće bez GPS uređaja i neće se prikazivati na mapi praćenja.`, confirmLabel: 'Ukloni uređaj' }))
                  if (assign(device.id, null)) toast.success('Uređaj uklonjen sa vozila', 'Uređaj je vraćen na lager.');
              }}
            >
              Ukloni
            </Button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/30 sm:grid-cols-4">
        <Mini label="Vozilo" value={vehicle ? vehicle.registration : 'Na lageru'} />
        <Mini label="Klijent" value={lk.customers.get(device.customerId)?.name ?? '—'} />
        <Mini label="Firmware" value={device.firmware} />
        <Mini label="Ugrađen" value={fmtDate(device.installedAt)} />
      </div>
      <Tabs
        className="px-5"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'telemetry', label: 'Telemetrija uživo' },
          { id: 'info', label: 'Tehnički podaci' },
          { id: 'log', label: 'Komunikacija i istorija' },
        ]}
      />
      <div className="p-5">
        {tab === 'telemetry' && <TelemetryPanel device={device} vehicle={vehicle} />}
        {tab === 'info' && (
          <div className="space-y-5">
            <KeyValue
              items={[
                { label: 'Model', value: device.model },
                { label: 'IMEI', value: <span className="font-mono">{device.imei}</span> },
                { label: 'Serijski broj', value: <span className="font-mono">{device.serial}</span> },
                { label: 'Firmware', value: device.firmware },
                { label: 'SIM broj', value: device.simNumber },
                { label: 'Operater', value: device.simOperator },
                { label: 'Primarni uređaj', value: device.primary ? 'Da' : 'Ne' },
                { label: 'Datum ugradnje', value: fmtDate(device.installedAt) },
                { label: 'Napomena', value: device.notes || '—' },
              ]}
            />
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Podržani parametri</div>
              <div className="flex flex-wrap gap-1.5">
                {['coords', 'speed', 'ignition', 'extVoltage', 'battery', 'gsm', 'satellites', 'odometer', 'rpm', 'fuel', 'din', 'dout'].map((k) => (
                  <Badge key={k} tone={device.supports.includes(k) ? 'green' : 'slate'}>
                    {k} {device.supports.includes(k) ? '✓' : '– N/A'}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        )}
        {tab === 'log' && (
          <div className="space-y-5">
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Poslednji primljeni paketi</div>
              {packets.length === 0 ? (
                <div className="text-xs text-slate-400">Nema primljenih paketa.</div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200/80 font-mono text-[11px] dark:border-slate-800">
                  {packets.map((p, i) => (
                    <div key={i} className="flex gap-4 border-b border-slate-100 px-3 py-1.5 last:border-0 dark:border-slate-800">
                      <span className="text-slate-400">{fmtDateTimeSec(p.t)}</span>
                      <span>{p.codec}</span>
                      <span>{p.size} B</span>
                      <span className="text-slate-500">IO elemenata: {p.io}</span>
                      <span className="ml-auto text-emerald-600">ACK</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Istorija dodela i aktivnosti</div>
              <ul className="space-y-2">
                {log.length === 0 && <li className="text-xs text-slate-400">Nema zabeleženih aktivnosti.</li>}
                {log.map((a) => (
                  <li key={a.id} className="flex gap-3 text-[13px]">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                    <div>
                      <div className="text-slate-800 dark:text-slate-100">{a.action}</div>
                      <div className="text-[11px] text-slate-400">
                        {fmtDateTime(a.timestamp)} · {a.userName}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
      <AssignDeviceDialog open={assignOpen} onClose={() => setAssignOpen(false)} device={device} />
      <CommunicationTest device={device} open={testOpen} onClose={() => setTestOpen(false)} />
    </div>
  );
}

function Mini({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{label}</div>
      <div className="truncate text-[13px] font-semibold text-slate-800 dark:text-slate-100">{value}</div>
    </div>
  );
}
