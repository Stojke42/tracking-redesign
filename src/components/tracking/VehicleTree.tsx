import { useMemo, useState } from 'react';
import { Building2, ChevronDown, ChevronRight, Filter, Search, X } from 'lucide-react';
import { Checkbox, Input, MultiSelect, cn, Button } from '@/components/ui';
import { useScope } from '@/hooks/useScope';
import { useLive } from '@/store/live';
import { useUi } from '@/store/ui';
import { VEHICLE_STATE_META, VEHICLE_TYPE_ICONS, VEHICLE_TYPE_LABELS } from '@/lib/labels';
import { fmtDuration, matches } from '@/lib/format';
import type { Vehicle, VehicleLive, VehicleType } from '@/types';
import { useLookups } from '@/hooks/useScope';
import { inGroup } from '@/lib/scope';

type StatusFilter = 'all' | 'moving' | 'parked' | 'offline' | 'nogps';

export function VehicleStatusBadge({ live, compact }: { live?: VehicleLive; compact?: boolean }) {
  const state = live?.state ?? 'nogps';
  const m = VEHICLE_STATE_META[state];
  let text: string = m.label;
  if (state === 'moving') text = `${live!.speed} km/h`;
  if (state === 'parked' && live?.parkedSince && !compact) text = `Parkirano · ${fmtDuration((Date.now() - live.parkedSince) / 60000)}`;
  if (state === 'parked' && compact) text = 'Parkirano';
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium', state === 'moving' ? 'text-emerald-600 dark:text-emerald-400' : state === 'nogps' ? 'text-slate-400' : 'text-tertiary')}>
      <span className="relative flex h-2 w-2">
        {state === 'moving' && <span className="pulse-ring absolute inline-flex h-full w-full rounded-full" style={{ background: m.color }} />}
        <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: m.color }} />
      </span>
      {text}
    </span>
  );
}

export function VehicleTree({ onFocus }: { onFocus?: (v: Vehicle) => void }) {
  const scope = useScope();
  const { customers } = useLookups();
  const positions = useLive((s) => s.positions);
  const selected = useUi((s) => s.selectedVehicleIds);
  const setSelected = useUi((s) => s.setSelected);
  const toggleVehicle = useUi((s) => s.toggleVehicle);
  const focusId = useUi((s) => s.focusVehicleId);
  const [q, setQ] = useState('');
  const [types, setTypes] = useState<VehicleType[]>([]);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [showFilters, setShowFilters] = useState(false);

  const nFilters = types.length + groupIds.length;
  const typeOpts = useMemo(() => {
    const n = new Map<string, number>();
    scope.vehicles.forEach((v) => n.set(v.type, (n.get(v.type) ?? 0) + 1));
    return (Object.keys(VEHICLE_TYPE_LABELS) as VehicleType[]).map((t) => ({ value: t, label: VEHICLE_TYPE_LABELS[t], hint: String(n.get(t) ?? 0) }));
  }, [scope.vehicles]);
  const groupOpts = useMemo(() => {
    const multi = new Set(scope.groups.map((g) => g.customerId)).size > 1;
    return scope.groups.map((g) => ({
      value: g.id,
      label: multi ? `${g.name} · ${customers.get(g.customerId)?.name ?? ''}` : g.name,
      hint: String(scope.vehicles.filter((v) => inGroup(v, g.id)).length),
    }));
  }, [scope.groups, scope.vehicles, customers]);
  const stateOf = (v: Vehicle) => positions[v.id]?.state ?? 'nogps';
  const visible = useMemo(
    () =>
      scope.vehicles.filter((v) => {
        if (!matches(q, v.registration, v.name)) return false;
        if (types.length && !types.includes(v.type)) return false;
        if (groupIds.length && !groupIds.some((g) => inGroup(v, g))) return false;
        const st = stateOf(v);
        if (status === 'moving' && st !== 'moving') return false;
        if (status === 'parked' && st !== 'parked' && st !== 'idle') return false;
        if (status === 'offline' && st !== 'offline') return false;
        if (status === 'nogps' && st !== 'nogps') return false;
        return true;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope.vehicles, q, types, groupIds, status, positions],
  );
  const selectable = (v: Vehicle) => scope.trackableVehicleIds.has(v.id);
  const allSelectable = visible.filter(selectable).map((v) => v.id);

  const counts = useMemo(() => {
    const c = { all: scope.vehicles.length, moving: 0, parked: 0, offline: 0, nogps: 0 };
    for (const v of scope.vehicles) {
      const s = positions[v.id]?.state ?? 'nogps';
      if (s === 'moving') c.moving++;
      else if (s === 'parked' || s === 'idle') c.parked++;
      else if (s === 'offline') c.offline++;
      else c.nogps++;
    }
    return c;
  }, [scope.vehicles, positions]);

  const tree = useMemo(() => {
    const byCustomer = new Map<string, { groupId: string; name: string; color: string; vehicles: Vehicle[] }[]>();
    for (const g of scope.groups) {
      const vs = visible.filter((v) => inGroup(v, g.id)).sort((a, b) => a.registration.localeCompare(b.registration));
      if (!vs.length && (q || nFilters || status !== 'all')) continue;
      const arr = byCustomer.get(g.customerId) ?? [];
      arr.push({ groupId: g.id, name: g.name, color: g.color, vehicles: vs });
      byCustomer.set(g.customerId, arr);
    }
    return Array.from(byCustomer.entries());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope.groups, visible, q, types, groupIds, status]);

  const setGroup = (ids: string[], on: boolean) => {
    const s = new Set(selected);
    ids.forEach((id) => (on ? s.add(id) : s.delete(id)));
    setSelected(Array.from(s));
  };

  const chips: { id: StatusFilter; label: string; count: number; color: string }[] = [
    { id: 'all', label: 'Sva', count: counts.all, color: '#64748b' },
    { id: 'moving', label: 'U pokretu', count: counts.moving, color: VEHICLE_STATE_META.moving.color },
    { id: 'parked', label: 'Parkirana', count: counts.parked, color: VEHICLE_STATE_META.parked.color },
    { id: 'offline', label: 'Offline', count: counts.offline, color: VEHICLE_STATE_META.offline.color },
    { id: 'nogps', label: 'Bez GPS', count: counts.nogps, color: '#cbd5e1' },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2.5 border-b border-slate-100 p-3 dark:border-slate-800">
        <div className="flex gap-2">
          <Input icon={Search} inputSize="sm" placeholder="Registracija ili naziv…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="relative shrink-0">
            <Button size="icon-sm" variant={showFilters || nFilters ? 'primary' : 'outline'} icon={Filter} onClick={() => setShowFilters(!showFilters)} title="Filter po tipu i grupi vozila" aria-expanded={showFilters} />
            {nFilters > 0 && <span className="pointer-events-none absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">{nFilters}</span>}
          </div>
        </div>
        {showFilters && (
          <div className="space-y-2 rounded-lg bg-secondary p-2">
            <MultiSelect inputSize="sm" options={typeOpts} value={types} onChange={(v) => setTypes(v as VehicleType[])} placeholder="Svi tipovi vozila – pretraži…" />
            <MultiSelect inputSize="sm" options={groupOpts} value={groupIds} onChange={setGroupIds} placeholder="Sve grupe vozila – pretraži…" />
            {nFilters > 0 && (
              <button type="button" onClick={() => { setTypes([]); setGroupIds([]); }} className="inline-flex items-center gap-1 text-xs font-medium text-brand-secondary hover:underline">
                <X size={12} />Poništi filter ({visible.length} od {scope.vehicles.length} vozila)
              </button>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter po statusu">
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={status === c.id}
              onClick={() => setStatus(c.id)}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ring-1 ring-inset transition duration-100 ease-linear outline-brand focus-visible:outline-2',
                status === c.id ? 'bg-active text-secondary_hover ring-primary' : 'bg-primary text-tertiary ring-secondary hover:bg-primary_hover hover:text-secondary',
              )}
            >
              {c.id !== 'all' && <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />}
              {c.label}
              <span className="opacity-60">{c.count}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <Checkbox
            checked={allSelectable.length > 0 && allSelectable.every((id) => selected.includes(id))}
            indeterminate={allSelectable.some((id) => selected.includes(id)) && !allSelectable.every((id) => selected.includes(id))}
            onChange={(v) => setGroup(allSelectable, v)}
            label={<span className="text-xs font-medium">Izaberi sva dostupna</span>}
          />
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-brand-50 px-1.5 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-200">{selected.length} izabrano</span>
            {selected.length > 0 && (
              <button onClick={() => setSelected([])} className="flex items-center gap-0.5 text-xs font-medium text-slate-500 hover:text-red-600">
                <X size={12} /> Poništi
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {tree.length === 0 && <div className="px-3 py-10 text-center text-xs text-slate-400">Nema vozila koja odgovaraju filteru.</div>}
        {tree.map(([cid, groups]) => {
          const cKey = `c-${cid}`;
          const cIds = groups.flatMap((g) => g.vehicles.filter(selectable).map((v) => v.id));
          const cAll = cIds.length > 0 && cIds.every((id) => selected.includes(id));
          const cSome = cIds.some((id) => selected.includes(id));
          return (
            <div key={cid} className="mb-1">
              <div className="flex items-center gap-1.5 rounded-lg px-1.5 py-1.5 hover:bg-primary_hover/50">
                <button onClick={() => setCollapsed((s) => ({ ...s, [cKey]: !s[cKey] }))} className="text-slate-400">
                  {collapsed[cKey] ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                </button>
                <Checkbox checked={cAll} indeterminate={!cAll && cSome} onChange={(v) => setGroup(cIds, v)} disabled={!cIds.length} />
                <Building2 size={14} className="text-slate-400" />
                <span className="truncate text-[12px] font-bold uppercase tracking-wide text-secondary">{customers.get(cid)?.name.replace(' d.o.o.', '')}</span>
              </div>
              {!collapsed[cKey] &&
                groups.map((g) => {
                  const gIds = g.vehicles.filter(selectable).map((v) => v.id);
                  const all = gIds.length > 0 && gIds.every((id) => selected.includes(id));
                  const some = gIds.some((id) => selected.includes(id));
                  const moving = g.vehicles.filter((v) => stateOf(v) === 'moving').length;
                  return (
                    <div key={g.groupId} className="ml-4">
                      <div className="flex items-center gap-1.5 rounded-lg px-1.5 py-1.5 hover:bg-primary_hover/50">
                        <button onClick={() => setCollapsed((s) => ({ ...s, [g.groupId]: !s[g.groupId] }))} className="text-slate-400">
                          {collapsed[g.groupId] ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                        </button>
                        <Checkbox checked={all} indeterminate={!all && some} onChange={(v) => setGroup(gIds, v)} disabled={!gIds.length} />
                        <span className="h-2.5 w-2.5 rounded-[4px]" style={{ background: g.color }} />
                        <button className="flex-1 truncate text-left text-sm font-semibold text-primary" onClick={() => setGroup(gIds, !all)}>
                          {g.name}
                        </button>
                        <span className="text-xs font-medium text-slate-400">
                          {moving > 0 && <span className="text-emerald-600">{moving}▲ </span>}
                          {g.vehicles.length}
                        </span>
                      </div>
                      {!collapsed[g.groupId] && (
                        <ul className="ml-5 border-l border-slate-100 pl-1.5 dark:border-slate-800">
                          {g.vehicles.map((v) => {
                            const live = positions[v.id];
                            const can = selectable(v);
                            const TypeIcon = VEHICLE_TYPE_ICONS[v.type];
                            const isSel = selected.includes(v.id);
                            return (
                              <li
                                key={v.id}
                                onClick={() => (can ? onFocus?.(v) : undefined)}
                                className={cn(
                                  'group flex items-center gap-2 rounded-lg px-1.5 py-1.5 transition',
                                  can ? 'cursor-pointer hover:bg-primary_hover/60' : 'opacity-55',
                                  focusId === v.id && 'bg-brand-50/70 dark:bg-brand-500/10',
                                )}
                                title={can ? 'Klik – prikaži na mapi' : 'Vozilo nema GPS uređaj i ne može se pratiti'}
                              >
                                <Checkbox checked={isSel} onChange={() => toggleVehicle(v.id)} disabled={!can} />
                                <div
                                  className={cn(
                                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                                    !can ? 'bg-slate-100 text-slate-400 dark:bg-slate-800' : live?.state === 'moving' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10' : 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300',
                                  )}
                                >
                                  <TypeIcon size={15} />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-sm font-semibold text-primary">{v.registration}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <VehicleStatusBadge live={live} />
                                  </div>
                                </div>
                                <span className="hidden max-w-[80px] truncate text-xs text-slate-400 group-hover:inline">{v.name}</span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
