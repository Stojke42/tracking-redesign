import { useEffect, useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, Clock, Download, Fuel, Gauge, MapPin, Pause, Play, Route as RouteIcon, SkipBack, Timer, User } from 'lucide-react';
import { Badge, Button, Select, cn } from '@/components/ui';
import { useLookups, useScope } from '@/hooks/useScope';
import { useUi } from '@/store/ui';
import { useDb } from '@/store/db';
import { EVENTS_BY_ROUTE, ROUTE_POINTS } from '@/lib/seed';
import { EVENT_META, ROUTE_TYPE_LABELS, ROUTE_TYPE_TONE, VEHICLE_TYPE_ICONS } from '@/lib/labels';
import { fmtDateTime, fmtDuration, fmtKm, fmtL, fmtNum, fmtSigned, fmtTime, fmtTimeSec } from '@/lib/format';
import { interpolateAt } from '@/components/map/FleetMap';
import { exportRows } from '@/lib/export';
import { toast } from '@/store/toast';
import type { EnrichedRoute } from '@/lib/classification';
import type { RouteType } from '@/types';

type Series = 'speed' | 'fuel' | 'rpm' | 'ign';
const SERIES: Record<Series, { label: string; color: string; unit: string }> = {
  speed: { label: 'Brzina', color: '#2b7fff', unit: 'km/h' },
  fuel: { label: 'Gorivo', color: '#10b981', unit: 'L' },
  rpm: { label: 'RPM', color: '#f97316', unit: 'RPM' },
  ign: { label: 'Kontakt', color: '#8b5cf6', unit: '' },
};

export function TelemetryChart({ routeId, start, height = 210 }: { routeId: string; start: string; height?: number }) {
  const pts = ROUTE_POINTS[routeId] ?? [];
  const cursor = useUi((s) => s.cursor);
  const setUi = useUi((s) => s.set);
  const [on, setOn] = useState<Record<Series, boolean>>({ speed: true, fuel: true, rpm: false, ign: true });
  const startMs = new Date(start).getTime();
  const data = useMemo(() => pts.map((p) => ({ t: p[0], speed: p[3], rpm: p[4], fuel: p[5], ign: p[6] ? 1 : 0 })), [pts]);
  const events = EVENTS_BY_ROUTE[routeId] ?? [];
  const maxFuel = Math.max(...data.map((d) => d.fuel), 1);
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {(Object.keys(SERIES) as Series[]).map((k) => (
          <button
            key={k}
            onClick={() => setOn((s) => ({ ...s, [k]: !s[k] }))}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset transition',
              on[k] ? 'bg-white text-slate-800 ring-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-600' : 'bg-slate-50 text-slate-400 ring-slate-200 line-through dark:bg-slate-900 dark:ring-slate-800',
            )}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: on[k] ? SERIES[k].color : '#cbd5e1' }} />
            {SERIES[k].label}
          </button>
        ))}
      </div>
      <div style={{ height }} className="select-none">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 6, right: 4, bottom: 0, left: -18 }}
            onClick={(e) => {
              if (e && e.activeLabel !== undefined) setUi({ cursor: Number(e.activeLabel), playing: false });
            }}
            style={{ cursor: 'crosshair' }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.18} vertical={false} />
            <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(t) => fmtTime(startMs + t * 1000)} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} minTickGap={28} />
            <YAxis yAxisId="speed" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} domain={[0, (max: number) => Math.max(60, Math.ceil(max / 20) * 20)]} />
            <YAxis yAxisId="fuel" hide domain={[0, maxFuel * 1.1]} />
            <YAxis yAxisId="rpm" hide domain={[0, 4500]} />
            <YAxis yAxisId="ign" hide domain={[0, 5]} />
            <Tooltip
              contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12, boxShadow: '0 10px 30px -12px rgba(15,33,71,.25)' }}
              labelFormatter={(t) => fmtTimeSec(startMs + Number(t) * 1000)}
              formatter={(v: number, n: string) => {
                const k = n as Series;
                if (k === 'ign') return [v ? 'Uključen' : 'Isključen', 'Kontakt'];
                return [`${fmtNum(v, k === 'fuel' ? 1 : 0)} ${SERIES[k].unit}`, SERIES[k].label];
              }}
            />
            {on.ign && <Area yAxisId="ign" dataKey="ign" type="stepAfter" stroke={SERIES.ign.color} fill={SERIES.ign.color} fillOpacity={0.12} strokeWidth={1.2} isAnimationActive={false} />}
            {on.fuel && <Line yAxisId="fuel" dataKey="fuel" stroke={SERIES.fuel.color} strokeWidth={2} dot={false} isAnimationActive={false} />}
            {on.rpm && <Line yAxisId="rpm" dataKey="rpm" stroke={SERIES.rpm.color} strokeWidth={1.4} dot={false} isAnimationActive={false} />}
            {on.speed && <Area yAxisId="speed" dataKey="speed" type="monotone" stroke={SERIES.speed.color} fill={SERIES.speed.color} fillOpacity={0.12} strokeWidth={2} dot={false} isAnimationActive={false} />}
            {on.speed &&
              events
                .filter((e) => e.type === 'speeding')
                .map((e) => {
                  const p = pts[e.pointIndex];
                  return p ? <ReferenceDot key={e.id} yAxisId="speed" x={p[0]} y={p[3]} r={4} fill="#ef4444" stroke="white" strokeWidth={1.5} /> : null;
                })}
            {cursor !== null && <ReferenceLine yAxisId="speed" x={cursor} stroke="#0f2147" strokeWidth={1.5} strokeDasharray="3 2" />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-[10px] text-slate-400">Klik na grafikon označava odgovarajuću tačku na ruti.</p>
    </div>
  );
}

export function RoutePlaybackBar({ route }: { route: EnrichedRoute }) {
  const pts = ROUTE_POINTS[route.id] ?? [];
  const cursor = useUi((s) => s.cursor) ?? 0;
  const playing = useUi((s) => s.playing);
  const speed = useUi((s) => s.playbackSpeed);
  const setUi = useUi((s) => s.set);
  const { vehicles } = useLookups();
  const total = pts.length ? pts[pts.length - 1][0] : 0;
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const t = setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      const c = useUi.getState().cursor ?? 0;
      const next = c + dt * useUi.getState().playbackSpeed * 10;
      if (next >= total) {
        setUi({ cursor: total, playing: false });
        clearInterval(t);
        return;
      }
      setUi({ cursor: next });
    }, 50);
    return () => clearInterval(t);
  }, [playing, total, setUi]);
  const pos = interpolateAt(pts, cursor);
  const startMs = new Date(route.start).getTime();
  const v = vehicles.get(route.vehicleId);
  const Icon = v ? VEHICLE_TYPE_ICONS[v.type] : RouteIcon;
  return (
    <div className="pointer-events-auto w-full max-w-3xl animate-pop rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-panel backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
      <div className="flex items-center gap-2.5">
        <Button size="icon-sm" variant="ghost" icon={SkipBack} onClick={() => setUi({ cursor: 0, playing: false })} title="Na početak" />
        <Button
          size="icon"
          variant="primary"
          icon={playing ? Pause : Play}
          onClick={() => setUi({ playing: !playing, cursor: cursor >= total ? 0 : cursor })}
          className="rounded-full"
          title={playing ? 'Pauza' : 'Pusti'}
        />
        <div className="min-w-0 flex-1">
          <input
            type="range"
            min={0}
            max={total}
            step={1}
            value={cursor}
            onChange={(e) => setUi({ cursor: Number(e.target.value), playing: false })}
            className="h-1.5 w-full cursor-pointer accent-brand-600"
          />
          <div className="mt-0.5 flex justify-between text-[10px] tabular-nums text-slate-400">
            <span>{fmtTime(route.start)}</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">{fmtTimeSec(startMs + cursor * 1000)}</span>
            <span>{fmtTime(route.end)}</span>
          </div>
        </div>
        <div className="w-[84px] shrink-0">
          <Select inputSize="sm" value={speed} onChange={(e) => setUi({ playbackSpeed: Number(e.target.value) })} title="Brzina reprodukcije">
            {[1, 4, 8, 16, 32, 64].map((s) => (
              <option key={s} value={s}>
                {s * 10}×
              </option>
            ))}
          </Select>
        </div>
      </div>
      {pos && (
        <div className="mt-2 grid grid-cols-4 gap-2 border-t border-slate-100 pt-2 text-center dark:border-slate-800">
          <Metric icon={Icon} label="Pozicija" value={`${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`} mono />
          <Metric icon={Gauge} label="Brzina" value={`${pos.speed} km/h`} highlight={pos.speed > (v?.speedLimit ?? 130)} />
          <Metric icon={Fuel} label="Gorivo" value={`${fmtNum(pos.fuel, 1)} L`} />
          <Metric icon={Timer} label="RPM" value={fmtNum(pos.rpm)} />
        </div>
      )}
    </div>
  );
}

function Metric({ icon: Icon, label, value, mono, highlight }: { icon: typeof Gauge; label: string; value: string; mono?: boolean; highlight?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-center gap-1 text-[9px] font-medium uppercase tracking-wider text-slate-400">
        <Icon size={10} /> {label}
      </div>
      <div className={cn('truncate text-xs font-semibold text-slate-800 dark:text-slate-100', mono && 'font-mono text-[11px]', highlight && 'text-red-600 dark:text-red-400')}>{value}</div>
    </div>
  );
}

export function RouteDetails({ route, onBack }: { route: EnrichedRoute; onBack?: () => void }) {
  const lk = useLookups();
  const scope = useScope();
  const setRouteType = useDb((s) => s.setRouteType);
  const setUi = useUi((s) => s.set);
  const highlightEventId = useUi((s) => s.highlightEventId);
  const events = EVENTS_BY_ROUTE[route.id] ?? [];
  const v = lk.vehicles.get(route.vehicleId);
  const diff = route.avgConsumption - route.normative;
  const exportPoints = async () => {
    const pts = ROUTE_POINTS[route.id] ?? [];
    const st = new Date(route.start).getTime();
    await exportRows(
      pts,
      [
        { key: 't', label: 'Vreme', value: (p) => fmtTimeSec(st + p[0] * 1000) },
        { key: 'lat', label: 'Latitude', value: (p) => p[1] },
        { key: 'lng', label: 'Longitude', value: (p) => p[2] },
        { key: 'speed', label: 'Brzina (km/h)', value: (p) => p[3] },
        { key: 'rpm', label: 'RPM', value: (p) => p[4] },
        { key: 'fuel', label: 'Gorivo (L)', value: (p) => p[5] },
        { key: 'ign', label: 'Kontakt', value: (p) => (p[6] ? 'DA' : 'NE') },
      ],
      'csv',
      { title: `Ruta ${lk.reg(route.vehicleId)}`, filename: `ruta-${lk.reg(route.vehicleId)}` },
    );
    toast.success('Tačke rute su izvezene', `${pts.length} GPS tačaka (CSV)`);
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        {onBack && <Button size="icon-sm" variant="ghost" icon={ArrowLeft} onClick={onBack} title="Nazad na listu" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[15px] font-bold text-slate-900 dark:text-white">{lk.reg(route.vehicleId)}</span>
            <Badge tone={ROUTE_TYPE_TONE[route.type]}>{ROUTE_TYPE_LABELS[route.type]}</Badge>
          </div>
          <div className="truncate text-xs text-slate-500">
            {v?.name} · {fmtDateTime(route.start)}
          </div>
        </div>
        <Button size="xs" variant="outline" icon={Download} onClick={exportPoints}>
          GPS tačke
        </Button>
      </div>

      <div className="relative rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
        <div className="absolute bottom-7 left-[22px] top-7 w-px border-l-2 border-dashed border-slate-200 dark:border-slate-700" />
        <div className="relative flex gap-3">
          <div className="z-10 mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white ring-4 ring-white dark:ring-slate-900">
            <MapPin size={11} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-slate-400">Polazak · {fmtDateTime(route.start)}</div>
            <div className="truncate text-[13px] font-medium text-slate-800 dark:text-slate-100">{route.startAddress}</div>
            {route.startGeofence && <div className="text-[11px] text-brand-600 dark:text-brand-300">📍 {route.startGeofence.name}</div>}
          </div>
        </div>
        <div className="relative mt-3 flex gap-3">
          <div className="z-10 mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white ring-4 ring-white dark:ring-slate-900">
            <MapPin size={11} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-slate-400">Dolazak · {fmtDateTime(route.end)}</div>
            <div className="truncate text-[13px] font-medium text-slate-800 dark:text-slate-100">{route.endAddress}</div>
            {route.endGeofence && <div className="text-[11px] text-brand-600 dark:text-brand-300">📍 {route.endGeofence.name}</div>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Stat icon={RouteIcon} label="Distanca" value={fmtKm(route.distanceKm)} />
        <Stat icon={Clock} label="Vožnja" value={fmtDuration(route.durationMin - route.idleMin)} />
        <Stat icon={Timer} label="Prazan hod" value={fmtDuration(route.idleMin)} />
        <Stat icon={Gauge} label="Maks. brzina" value={`${route.maxSpeed} km/h`} warn={route.maxSpeed > (v?.speedLimit ?? 130)} />
        <Stat icon={Gauge} label="Prosečna" value={`${route.avgSpeed} km/h`} />
        <Stat icon={Fuel} label="Potrošeno" value={fmtL(route.fuelUsed)} />
        <Stat icon={Fuel} label="Prosek" value={`${fmtNum(route.avgConsumption, 1)} L/100`} />
        <Stat icon={Fuel} label="Normativ" value={`${fmtNum(route.normative, 1)} L/100`} />
        <Stat icon={Fuel} label="Razlika" value={`${fmtSigned(diff)} L/100`} warn={diff > 1} good={diff < -0.3} />
      </div>

      <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
        <User size={16} className="text-slate-400" />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-slate-400">Identifikovani vozač</div>
          <div className="text-[13px] font-medium">{lk.empName(route.driverId)}</div>
        </div>
        <div className="w-40">
          <div className="mb-0.5 text-[11px] text-slate-400">Klasifikacija {route.overridden && <span className="text-amber-600">(ručno)</span>}</div>
          <Select
            inputSize="sm"
            value={route.overridden ? route.type : ''}
            disabled={!scope.can('vehicles.edit')}
            onChange={(e) => {
              if (setRouteType(route.id, (e.target.value || null) as RouteType | null)) toast.success('Klasifikacija vožnje ažurirana');
            }}
          >
            <option value="">Automatski: {ROUTE_TYPE_LABELS[route.autoType]}</option>
            <option value="business">Poslovna</option>
            <option value="private">Privatna</option>
            <option value="unclassified">Neklasifikovana</option>
          </Select>
        </div>
      </div>

      <div>
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Telemetrija</div>
        <TelemetryChart routeId={route.id} start={route.start} />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Događaji na ruti</div>
          <Badge tone={events.length ? 'amber' : 'slate'}>{events.length}</Badge>
        </div>
        {events.length === 0 && <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-700">Bez zabeleženih događaja na ovoj ruti.</div>}
        <ul className="space-y-1.5">
          {events.map((e) => {
            const m = EVENT_META[e.type];
            const pts = ROUTE_POINTS[route.id];
            return (
              <li key={e.id}>
                <button
                  onClick={() => setUi({ highlightEventId: e.id, cursor: pts?.[e.pointIndex]?.[0] ?? (new Date(e.timestamp).getTime() - new Date(route.start).getTime()) / 1000, playing: false })}
                  className={cn(
                    'flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition',
                    highlightEventId === e.id ? 'border-brand-300 bg-brand-50/60 dark:border-brand-500/40 dark:bg-brand-500/10' : 'border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50',
                  )}
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: m.color }}>
                    <m.icon size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">{m.label}</span>
                      <span className="text-[11px] tabular-nums text-slate-400">{fmtTime(e.timestamp)}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{e.description}</div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, warn, good }: { icon: typeof Gauge; label: string; value: string; warn?: boolean; good?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
        <Icon size={11} /> {label}
      </div>
      <div className={cn('mt-0.5 text-[13px] font-semibold text-slate-800 dark:text-slate-100', warn && 'text-red-600 dark:text-red-400', good && 'text-emerald-600 dark:text-emerald-400')}>{value}</div>
    </div>
  );
}
