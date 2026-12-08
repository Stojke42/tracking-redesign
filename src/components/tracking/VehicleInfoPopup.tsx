import { useNavigate } from 'react-router-dom';
import { Fuel, History, Info, KeyRound, Gauge, Clock, Users } from 'lucide-react';
import { Badge, Button, ProgressBar } from '@/components/ui';
import { useLookups, useScope } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { useVehiclePhoto } from '@/components/media/Photos';
import { vehicleGroupIds } from '@/lib/scope';
import { useUi, todayStr } from '@/store/ui';
import { VEHICLE_STATE_META, VEHICLE_TYPE_ICONS, VEHICLE_TYPE_LABELS } from '@/lib/labels';
import { fmtKm, fmtNum, fmtRelative } from '@/lib/format';
import type { Vehicle, VehicleLive } from '@/types';
import { ImmobilizerControl } from './ImmobilizerControl';

export function VehicleInfoPopup({ v, live }: { v: Vehicle; live: VehicleLive }) {
  const { empName, groups } = useLookups();
  const scope = useScope();
  const idents = useDb((s) => s.db.driverIdentifications);
  const nav = useNavigate();
  const setUi = useUi((s) => s.set);
  const ident = idents.find((i) => i.vehicleId === v.id);
  const Icon = VEHICLE_TYPE_ICONS[v.type];
  const photo = useVehiclePhoto(v.id);
  const m = VEHICLE_STATE_META[live.state];
  const fuelPct = (live.fuel / v.tankCapacity) * 100;
  const openHistory = () => {
    const sel = useUi.getState().selectedVehicleIds;
    setUi({
      selectedVehicleIds: sel.includes(v.id) ? sel : [...sel, v.id],
      reportPanelOpen: true,
      reportTab: 'routes',
      selectedRouteId: null,
      filters: { ...useUi.getState().filters, dateFrom: todayStr(), dateTo: todayStr() },
    });
  };
  return (
    <div className="w-[300px]">
      <div className="flex items-center gap-3 border-b border-slate-100 p-3.5 pr-8 dark:border-slate-800">
        {photo ? (
          <div className="relative shrink-0">
            <img src={photo} alt="" className="h-10 w-14 rounded-xl object-cover ring-1 ring-secondary" />
            <span className="absolute -right-1 -bottom-1 h-3.5 w-3.5 rounded-full ring-2 ring-white dark:ring-slate-900" style={{ background: m.color }} title={m.label} />
          </div>
        ) : (
          <div className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: m.color }}>
            <Icon size={20} />
          </div>
        )}
        <div className="min-w-0">
          <div className="text-[15px] font-bold text-primary">{v.registration}</div>
          <div className="truncate text-xs text-slate-500">
            {v.name} · {VEHICLE_TYPE_LABELS[v.type]}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 p-3.5 text-xs">
        <Row icon={Gauge} label="Brzina" value={<span className="font-semibold">{live.speed} km/h</span>} />
        <Row icon={KeyRound} label="Kontakt" value={<Badge tone={live.ignition ? 'green' : 'slate'}>{live.ignition ? 'Uključen' : 'Isključen'}</Badge>} />
        <Row icon={Users} label="Vozač" value={empName(ident?.activeDriverId ?? v.defaultDriverId)} />
        <Row icon={Clock} label="Poslednji podatak" value={fmtRelative(live.lastUpdate)} />
        <Row icon={Info} label="Grupa" value={vehicleGroupIds(v).filter((g) => scope.groupIds.has(g)).map((g) => groups.get(g)?.name).join(', ') || '—'} />
        <Row icon={History} label="Kilometraža" value={fmtKm(live.odometer, 0)} />
        <div className="col-span-2">
          <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <Fuel size={12} /> Nivo goriva
            </span>
            <span className="font-semibold text-primary">
              {fmtNum(live.fuel, 1)} L / {v.tankCapacity} L
            </span>
          </div>
          <ProgressBar value={fuelPct} tone={fuelPct < 20 ? 'red' : fuelPct < 35 ? 'amber' : 'green'} />
        </div>
      </div>
      <div className="flex items-center gap-1.5 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
        <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />
        <span className="font-medium text-tertiary">{m.label}</span>
        <span className="ml-auto font-mono text-slate-400">
          {live.lat.toFixed(5)}, {live.lng.toFixed(5)}
        </span>
      </div>
      {v.immobilizer && scope.can('vehicles.immobilize') && (
        <div className="border-t border-slate-100 px-3 pt-3 dark:border-slate-800 [&>*]:w-full">
          <ImmobilizerControl vehicle={v} compact />
        </div>
      )}
      <div className="flex gap-2 p-3">
        {scope.can('garage.view') && (
          <Button size="sm" variant="outline" icon={Info} className="flex-1" onClick={() => nav(`/garage/vehicles/${v.id}`)}>
            Detalji vozila
          </Button>
        )}
        {scope.can('routes.view') && (
          <Button size="sm" variant="primary" icon={History} className="flex-1" onClick={openHistory}>
            Istorija kretanja
          </Button>
        )}
      </div>
    </div>
  );
}

function Row({ icon: Icon, label, value }: { icon: typeof Info; label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-slate-400">
        <Icon size={11} /> {label}
      </div>
      <div className="mt-0.5 truncate text-primary">{value}</div>
    </div>
  );
}
