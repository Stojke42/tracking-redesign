import { useEffect, useState } from 'react';
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts';
import { Battery, Cpu, Fuel, Gauge, KeyRound, MapPin, Plug, Radio, Satellite, Signal, Timer, ToggleLeft } from 'lucide-react';
import { Badge, cn } from '@/components/ui';
import { useLive } from '@/store/live';
import { fmtDateTimeSec, fmtNum, fmtRelative } from '@/lib/format';
import type { GpsDevice, Vehicle, VehicleLive } from '@/types';

export function GaugeArc({ value, max, label, unit, color = '#2b7fff', size = 120 }: { value: number | null; max: number; label: string; unit: string; color?: string; size?: number }) {
  const pct = value === null ? 0 : Math.max(0, Math.min(1, value / max));
  const r = 44;
  const c = Math.PI * r;
  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size * 0.62} viewBox="0 0 100 62">
        <path d="M6 56 A44 44 0 0 1 94 56" fill="none" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth="9" strokeLinecap="round" />
        <path d="M6 56 A44 44 0 0 1 94 56" fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} style={{ transition: 'stroke-dasharray .8s ease' }} />
        <text x="50" y="47" textAnchor="middle" className="fill-slate-900 dark:fill-white" style={{ fontSize: 17, fontWeight: 700 }}>
          {value === null ? 'N/A' : fmtNum(value)}
        </text>
        <text x="50" y="59" textAnchor="middle" className="fill-slate-400" style={{ fontSize: 7.5 }}>
          {unit}
        </text>
      </svg>
      <div className="-mt-0.5 text-[11px] font-medium text-slate-500">{label}</div>
    </div>
  );
}

function Spark({ data, k, color, domain }: { data: Record<string, number>[]; k: string; color: string; domain?: [number, number] }) {
  return (
    <div className="h-8">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 2, bottom: 2, left: 0, right: 0 }}>
          <YAxis hide domain={domain ?? ['auto', 'auto']} />
          <Line dataKey={k} stroke={color} strokeWidth={1.6} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function Tile({ icon: Icon, label, value, sub, unsupported, children, tone }: { icon: typeof Gauge; label: string; value?: React.ReactNode; sub?: React.ReactNode; unsupported?: boolean; children?: React.ReactNode; tone?: 'green' | 'red' | 'amber' }) {
  return (
    <div className={cn('rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900', unsupported && 'bg-slate-50 dark:bg-slate-900/50')}>
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        <Icon size={12} /> {label}
      </div>
      {unsupported ? (
        <div className="mt-1.5 text-xs font-medium text-slate-400">Nije podržano · N/A</div>
      ) : (
        <>
          <div className={cn('mt-1 text-[15px] font-semibold text-slate-900 dark:text-white', tone === 'green' && 'text-emerald-600 dark:text-emerald-400', tone === 'red' && 'text-red-600', tone === 'amber' && 'text-amber-600')}>{value}</div>
          {sub && <div className="text-[11px] text-slate-400">{sub}</div>}
          {children}
        </>
      )}
    </div>
  );
}

/** Live technical telemetry for a GPS device. Coordinates are shown as raw values only (no map). */
export function TelemetryPanel({ device, vehicle }: { device: GpsDevice; vehicle: Vehicle | null }) {
  const live: VehicleLive | undefined = useLive((s) => (vehicle ? s.positions[vehicle.id] : undefined));
  const tick = useLive((s) => s.tick);
  const [hist, setHist] = useState<{ speed: number; ext: number; rpm: number; fuel: number }[]>([]);
  useEffect(() => setHist([]), [device.id]);
  useEffect(() => {
    if (!live) return;
    setHist((h) => [...h.slice(-39), { speed: live.speed, ext: live.extVoltage, rpm: live.rpm, fuel: live.fuel }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, device.id]);
  const sup = (k: string) => device.supports.includes(k);
  if (!vehicle || !live || device.status === 'stock') {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
        <Cpu className="mx-auto mb-2 text-slate-300" />
        Uređaj nije ugrađen u vozilo – nema telemetrije. Dodelite uređaj vozilu da biste započeli komunikaciju.
      </div>
    );
  }
  const offline = live.state === 'offline';
  const heavy = vehicle.type === 'truck' || vehicle.type === 'bus';
  const gsmBars = Math.max(0, Math.min(5, live.gsm));
  return (
    <div className="space-y-3">
      <div className={cn('flex items-center gap-3 rounded-xl p-3', offline ? 'bg-red-50 dark:bg-red-500/10' : 'bg-emerald-50 dark:bg-emerald-500/10')}>
        <span className="relative flex h-3 w-3">
          {!offline && <span className="pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-500" />}
          <span className={cn('relative inline-flex h-3 w-3 rounded-full', offline ? 'bg-red-500' : 'bg-emerald-500')} />
        </span>
        <div className="min-w-0 flex-1">
          <div className={cn('text-[13px] font-semibold', offline ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300')}>{offline ? 'Nema komunikacije sa uređajem' : 'Uređaj komunicira'}</div>
          <div className="text-[11px] text-slate-500">
            Poslednja komunikacija: {fmtDateTimeSec(live.lastUpdate)} ({fmtRelative(live.lastUpdate)})
          </div>
        </div>
        <Badge tone="slate">{device.model}</Badge>
      </div>
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <GaugeArc value={sup('speed') ? live.speed : null} max={heavy ? 110 : 160} label="Brzina" unit="km/h" color="#2b7fff" />
        <GaugeArc value={sup('rpm') ? live.rpm : null} max={heavy ? 3000 : 5000} label="Obrtaji" unit="RPM" color="#f97316" />
        <GaugeArc value={sup('fuel') ? Math.round(live.fuel) : null} max={vehicle.tankCapacity} label="Gorivo" unit={`L / ${vehicle.tankCapacity}`} color="#10b981" />
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        <Tile icon={MapPin} label="GPS koordinate" value={<span className="font-mono text-[13px]">{live.lat.toFixed(6)}</span>} sub={<span className="font-mono">{live.lng.toFixed(6)} · smer {Math.round(live.heading)}°</span>} />
        <Tile icon={KeyRound} label="Kontakt (ignition)" value={live.ignition ? 'Uključen' : 'Isključen'} tone={live.ignition ? 'green' : undefined} sub={`DIN1 = ${live.ignition ? 1 : 0}`} />
        <Tile icon={Satellite} label="GPS sateliti" value={live.satellites} sub={live.satellites >= 7 ? 'Dobar fiks (3D)' : live.satellites > 0 ? 'Slab signal' : 'Bez fiksa'} tone={live.satellites >= 7 ? 'green' : 'amber'} />
        <Tile icon={Plug} label="Spoljno napajanje" value={`${fmtNum(live.extVoltage, 1)} V`} tone={live.extVoltage < (heavy ? 23 : 11.8) ? 'red' : undefined} sub={heavy ? 'Sistem 24 V' : 'Sistem 12 V'}>
          {hist.length > 2 && <Spark data={hist} k="ext" color="#8b5cf6" />}
        </Tile>
        <Tile icon={Battery} label="Interna baterija" value={`${fmtNum(live.battery, 2)} V`} sub="Li-Ion 3,7 V" />
        <Tile icon={Signal} label="GSM signal" value={<span className="flex items-end gap-0.5">{[1, 2, 3, 4, 5].map((b) => <span key={b} className={cn('w-1.5 rounded-sm', b <= gsmBars ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700')} style={{ height: 4 + b * 3 }} />)}<span className="ml-1.5 text-xs text-slate-500">{gsmBars}/5</span></span>} sub={device.simOperator} />
        <Tile icon={Gauge} label="Brzina (trend)" value={`${live.speed} km/h`} unsupported={!sup('speed')}>
          {hist.length > 2 && <Spark data={hist} k="speed" color="#2b7fff" domain={[0, 140]} />}
        </Tile>
        <Tile icon={Timer} label="RPM (trend)" value={fmtNum(live.rpm)} unsupported={!sup('rpm')}>
          {hist.length > 2 && <Spark data={hist} k="rpm" color="#f97316" />}
        </Tile>
        <Tile icon={Fuel} label="Nivo goriva (CAN)" value={`${fmtNum(live.fuel, 1)} L`} unsupported={!sup('fuel')} sub={`${Math.round((live.fuel / vehicle.tankCapacity) * 100)} % rezervoara`} />
        <Tile icon={Radio} label="Odometar" value={`${fmtNum(live.odometer)} km`} unsupported={!sup('odometer')} sub="Virtuelni odometar" />
        <Tile
          icon={ToggleLeft}
          label="Digitalni ulazi"
          unsupported={!sup('din')}
          value={
            <div className="flex gap-1">
              {live.din.map((d, i) => (
                <span key={i} className={cn('rounded px-1.5 py-0.5 text-[10px] font-bold', d ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-400 dark:bg-slate-800')}>
                  DIN{i + 1}
                </span>
              ))}
            </div>
          }
          sub="1: kontakt · 2: vrata · 3: panik · 4: PTO"
        />
        <Tile
          icon={ToggleLeft}
          label="Digitalni izlazi"
          unsupported={!sup('dout')}
          value={
            <div className="flex gap-1">
              {live.dout.map((d, i) => (
                <span key={i} className={cn('rounded px-1.5 py-0.5 text-[10px] font-bold', d ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-400 dark:bg-slate-800')}>
                  DOUT{i + 1}
                </span>
              ))}
            </div>
          }
          sub="1: imobilajzer · 2: zujalica"
        />
      </div>
    </div>
  );
}
