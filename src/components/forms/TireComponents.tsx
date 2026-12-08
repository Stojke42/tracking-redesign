import { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowRightLeft, ArrowUpFromLine, CircleDot, Disc3, Link2, Pencil, Plus, Snowflake, Sun, SunSnow, Trash2, Unlink, Warehouse, X } from 'lucide-react';
import { Badge, Button, Card, DataTable, Drawer, EmptyState, KeyValue, Select, cn, type Column } from '@/components/ui';
import { useDb } from '@/store/db';
import { useLookups, useScope } from '@/hooks/useScope';
import { confirmDialog, toast } from '@/store/toast';
import { fmtDate, fmtDateTime, fmtNum } from '@/lib/format';
import { MIN_TREAD, SET_SEASON_META, SET_SEASONS, SET_STATUS_LABELS } from '@/lib/tires';
import { INVENTORY_STATUS_LABELS } from '@/lib/labels';
import { InventoryFormModal, StatusBadge } from './InventoryComponents';
import type { InventoryItem } from '@/types';

const SEASON_ICON = { Zimski: Snowflake, Letnji: Sun, Celogodišnji: SunSnow } as const;
const TIRE_TO_SET_SEASON: Record<string, string> = { Zimska: 'Zimski', Letnja: 'Letnji', Celogodišnja: 'Celogodišnji' };

export function SeasonBadge({ season }: { season: unknown }) {
  const key = String(season ?? '');
  const s = SET_SEASON_META[key] ?? SET_SEASON_META[TIRE_TO_SET_SEASON[key] ?? ''];
  if (!s) return <span className="text-quaternary">—</span>;
  const k = (SET_SEASON_META[key] ? key : TIRE_TO_SET_SEASON[key]) as keyof typeof SEASON_ICON;
  return <Badge tone={s.tone} icon={SEASON_ICON[k]}>{SET_SEASON_META[key] ? s.label : key}</Badge>;
}

export function SetStatusBadge({ status }: { status: string }) {
  const m = SET_STATUS_LABELS[status] ?? { label: status, tone: 'slate' as const };
  return <Badge tone={m.tone} dot>{m.label}</Badge>;
}

function Tread({ tire }: { tire: InventoryItem }) {
  const mm = Number(tire.attributes.treadDepth);
  if (!Number.isFinite(mm) || tire.attributes.treadDepth === null) return <span className="text-quaternary">—</span>;
  const min = MIN_TREAD[String(tire.attributes.season)] ?? 3;
  return <span className={cn('tabular-nums', mm < 1.6 + 0.01 || mm < min ? 'font-semibold text-error-primary' : mm < min + 1 ? 'font-semibold text-warning-primary' : '')}>{fmtNum(mm, 1)} mm</span>;
}

const useTireData = () => {
  const scope = useScope();
  const all = useDb((s) => s.db.inventory);
  return useMemo(() => {
    const ids = new Set(scope.inventory.map((i) => i.id));
    const sets = all.filter((i) => i.category === 'tire_sets' && ids.has(i.id));
    const tires = all.filter((i) => i.category === 'tires' && ids.has(i.id));
    const bySet = new Map<string, InventoryItem[]>();
    for (const t of tires) if (t.setId) bySet.set(t.setId, [...(bySet.get(t.setId) ?? []), t]);
    return { sets, tires, bySet, all };
  }, [all, scope.inventory]);
};

async function confirmMount(set: InventoryItem, all: InventoryItem[], reg: string) {
  const current = all.find((i) => i.category === 'tire_sets' && i.status === 'mounted' && i.vehicleId === set.vehicleId && i.id !== set.id);
  if (!current) return true;
  return confirmDialog({
    title: `Montirati „${set.name}”?`,
    description: `Na vozilu ${reg} je trenutno montiran „${current.name}”. On će biti demontiran i označen kao uskladišten – na vozilu može biti samo jedan komplet.`,
    confirmLabel: 'Montiraj',
    tone: 'primary',
  });
}

function useMountAction() {
  const lk = useLookups();
  const mount = useDb((s) => s.mountTireSet);
  const { all } = useTireData();
  return async (set: InventoryItem, on: boolean) => {
    const reg = lk.reg(set.vehicleId);
    if (on && !(await confirmMount(set, all, reg))) return;
    if (mount(set.id, on)) toast.success(on ? 'Komplet montiran' : 'Komplet demontiran', `${set.name} · ${reg}`);
  };
}

/* ------------------------------------------------------------------ */
/* Tire sets                                                           */
/* ------------------------------------------------------------------ */

function TireChips({ tires }: { tires: InventoryItem[] }) {
  if (tires.length === 0) return <div className="text-xs text-quaternary">Komplet je prazan – dodajte gume.</div>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {tires.map((t) => (
        <span key={t.id} title={`${t.name} · ${t.identifier}`} className="inline-flex items-center gap-1 rounded-md bg-secondary px-1.5 py-0.5 text-xs ring-1 ring-secondary ring-inset">
          <span className="font-semibold text-secondary">{String(t.attributes.position ?? '—')}</span>
          <Tread tire={t} />
        </span>
      ))}
    </div>
  );
}

export function TireSetCard({ set, tires, onOpen, showVehicle = true, highlight }: { set: InventoryItem; tires: InventoryItem[]; onOpen: () => void; showVehicle?: boolean; highlight?: boolean }) {
  const lk = useLookups();
  const scope = useScope();
  const doMount = useMountAction();
  const mounted = set.status === 'mounted';
  const Icon = SEASON_ICON[String(set.attributes.season) as keyof typeof SEASON_ICON] ?? Disc3;
  const canManage = scope.can('garage.manage');
  return (
    <Card padded={false} className={cn('flex flex-col overflow-hidden transition-shadow hover:shadow-md', highlight && 'ring-2 ring-brand')}>
      <button type="button" onClick={onOpen} className="flex-1 p-4 text-left outline-brand focus-visible:outline-2">
        <div className="flex items-start gap-3">
          <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', set.attributes.season === 'Zimski' ? 'bg-utility-blue-50 text-utility-blue-600' : set.attributes.season === 'Letnji' ? 'bg-utility-amber-50 text-utility-amber-600' : 'bg-utility-green-50 text-utility-green-600')}>
            <Icon size={20} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold text-primary">{set.name}</div>
            <div className="truncate font-mono text-xs text-tertiary">{set.identifier}</div>
          </div>
          <SetStatusBadge status={set.status} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-tertiary">
          <SeasonBadge season={set.attributes.season} />
          {showVehicle && <span>Vozilo: <b className="font-semibold text-secondary">{set.vehicleId ? lk.reg(set.vehicleId) : 'nije vezan'}</b></span>}
          <span>{String(set.attributes.dimension || '—')}</span>
          <span>{tires.length} gum{tires.length === 1 ? 'a' : 'e'}</span>
        </div>
        <div className="mt-3"><TireChips tires={tires} /></div>
        {!mounted && set.attributes.storage && <div className="mt-2 flex items-center gap-1 text-xs text-tertiary"><Warehouse size={12} aria-hidden /> {String(set.attributes.storage)}</div>}
      </button>
      {canManage && set.vehicleId && (
        <div className="flex justify-end border-t border-secondary px-4 py-2">
          {mounted ? (
            <Button size="sm" variant="outline" icon={ArrowDownToLine} onClick={() => doMount(set, false)}>Demontiraj</Button>
          ) : (
            <Button size="sm" variant="primary" icon={ArrowUpFromLine} onClick={() => doMount(set, true)}>Montiraj na {lk.reg(set.vehicleId)}</Button>
          )}
        </div>
      )}
    </Card>
  );
}

export function TireSetsView({ vehicleId }: { vehicleId?: string }) {
  const scope = useScope();
  const { sets, bySet } = useTireData();
  const [q, setQ] = useState('');
  const [season, setSeason] = useState('');
  const [status, setStatus] = useState('');
  const [veh, setVeh] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [edit, setEdit] = useState<InventoryItem | null | 'new'>(null);
  const lk = useLookups();
  const rows = sets
    .filter((s) => (vehicleId ? s.vehicleId === vehicleId : true))
    .filter((s) => (!season || s.attributes.season === season) && (!status || s.status === status) && (!veh || (veh === '__none' ? !s.vehicleId : s.vehicleId === veh)))
    .filter((s) => !q || `${s.name} ${s.identifier} ${lk.reg(s.vehicleId)} ${Object.values(s.attributes).join(' ')}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (a.status === b.status ? lk.reg(a.vehicleId).localeCompare(lk.reg(b.vehicleId)) || a.name.localeCompare(b.name) : a.status === 'mounted' ? -1 : 1));
  const open = sets.find((s) => s.id === openId) ?? null;
  const mountedCount = sets.filter((s) => s.status === 'mounted' && (!vehicleId || s.vehicleId === vehicleId)).length;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {!vehicleId && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Naziv, oznaka, registracija…" aria-label="Pretraga kompleta" className="h-9 w-60 rounded-lg bg-primary px-3 text-sm shadow-xs ring-1 ring-primary ring-inset outline-none focus:ring-2 focus:ring-brand" />}
        <Select inputSize="sm" value={season} onChange={(e) => setSeason(e.target.value)} className="w-40!" aria-label="Oznaka kompleta">
          <option value="">Sve oznake</option>
          {SET_SEASONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select inputSize="sm" value={status} onChange={(e) => setStatus(e.target.value)} className="w-40!" aria-label="Status kompleta">
          <option value="">Svi statusi</option>
          <option value="mounted">Montirani</option>
          <option value="stored">Demontirani</option>
        </Select>
        {!vehicleId && (
          <Select inputSize="sm" value={veh} onChange={(e) => setVeh(e.target.value)} className="w-44!" aria-label="Vozilo">
            <option value="">Sva vozila</option>
            <option value="__none">Nije vezan za vozilo</option>
            {scope.vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration}</option>)}
          </Select>
        )}
        <span className="text-sm text-tertiary">{rows.length} kompleta · {mountedCount} montirano</span>
        {scope.can('garage.manage') && <Button size="sm" variant="primary" icon={Plus} className="ml-auto" onClick={() => setEdit('new')}>Novi komplet</Button>}
      </div>
      {rows.length === 0 ? (
        <Card><EmptyState icon={Disc3} title="Nema kompleta guma" description={vehicleId ? 'Za ovo vozilo još nije vezan nijedan komplet.' : 'Nijedan komplet ne odgovara filterima.'} /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {rows.map((s) => <TireSetCard key={s.id} set={s} tires={bySet.get(s.id) ?? []} onOpen={() => setOpenId(s.id)} showVehicle={!vehicleId} highlight={!!vehicleId && s.status === 'mounted'} />)}
        </div>
      )}
      <TireSetDrawer set={open} onClose={() => setOpenId(null)} onEdit={(i) => setEdit(i)} />
      <InventoryFormModal open={edit !== null} onClose={() => setEdit(null)} category="tire_sets" item={edit === 'new' ? null : edit} defaultVehicleId={vehicleId} />
    </>
  );
}

function History({ item }: { item: InventoryItem }) {
  return (
    <ol className="relative space-y-3 border-l-2 border-secondary pl-4">
      {[...item.history].reverse().map((h, i) => (
        <li key={i} className="relative">
          <span className={cn('absolute left-[-21px] top-1 size-2.5 rounded-full ring-4 ring-bg-primary', h.action === 'mounted' || h.action === 'assigned' ? 'bg-success-solid' : h.action === 'demounted' || h.action === 'unassigned' ? 'bg-warning-solid' : 'bg-fg-quaternary')} />
          <div className="text-sm font-medium text-primary">{h.note}</div>
          <div className="text-xs text-tertiary">{fmtDateTime(h.date)} · {h.user}</div>
        </li>
      ))}
      {item.history.length === 0 && <li className="text-xs text-tertiary">Nema zabeleženih promena.</li>}
    </ol>
  );
}

export function TireSetDrawer({ set, onClose, onEdit }: { set: InventoryItem | null; onClose: () => void; onEdit: (i: InventoryItem) => void }) {
  const scope = useScope();
  const lk = useLookups();
  const { tires, bySet, sets } = useTireData();
  const upsert = useDb((s) => s.upsert);
  const remove = useDb((s) => s.remove);
  const moveTires = useDb((s) => s.moveTires);
  const doMount = useMountAction();
  const [linkTo, setLinkTo] = useState('');
  const [addTire, setAddTire] = useState('');
  const [newTire, setNewTire] = useState(false);
  useEffect(() => { setLinkTo(''); setAddTire(''); }, [set?.id]);
  if (!set) return null;
  const inSet = bySet.get(set.id) ?? [];
  const canManage = scope.can('garage.manage');
  const mounted = set.status === 'mounted';
  const candidates = tires.filter((t) => t.setId !== set.id && t.status !== 'disposed' && t.customerId === set.customerId);
  const stock = candidates.filter((t) => !t.setId);
  const fromSets = candidates.filter((t) => t.setId);
  const link = (vehicleId: string | null) => {
    const now = new Date().toISOString();
    const v = vehicleId ? scope.vehicles.find((x) => x.id === vehicleId) : null;
    const next: InventoryItem = {
      ...set,
      vehicleId,
      customerId: v?.customerId ?? set.customerId,
      status: vehicleId ? set.status : 'stored',
      history: [...set.history, { date: now, action: vehicleId ? 'assigned' : 'unassigned', vehicleId, note: vehicleId ? `Komplet vezan za vozilo ${lk.reg(vehicleId)}` : `Komplet odvezan od vozila ${lk.reg(set.vehicleId)}`, user: scope.user?.name ?? '' }],
    };
    if (upsert('inventory', next, 'garage.manage', vehicleId ? `Komplet „${set.name}” vezan za ${lk.reg(vehicleId)}` : `Komplet „${set.name}” odvezan od vozila`)) toast.success(vehicleId ? 'Komplet vezan za vozilo' : 'Komplet odvezan od vozila', lk.reg(vehicleId ?? set.vehicleId));
  };
  return (
    <Drawer
      open
      onClose={onClose}
      title={set.name}
      subtitle={`Komplet guma · ${set.identifier}`}
      width="lg"
      footer={
        canManage && (
          <>
            <Button variant="ghost" icon={Trash2} className="mr-auto text-error-primary" onClick={async () => {
              if (await confirmDialog({ title: `Obrisati „${set.name}”?`, description: inSet.length ? `Komplet se briše, a njegove gume (${inSet.length}) ostaju u spisku guma kao „Na lageru”.` : 'Komplet će biti trajno uklonjen.', confirmLabel: 'Obriši' })) {
                if (remove('inventory', set.id, 'garage.manage', `Obrisan komplet „${set.name}”`)) { toast.success('Komplet obrisan'); onClose(); }
              }
            }}>Obriši</Button>
            <Button variant="primary" icon={Pencil} onClick={() => onEdit(set)}>Izmeni</Button>
          </>
        )
      }
    >
      <div className="space-y-6 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <SetStatusBadge status={set.status} />
          <SeasonBadge season={set.attributes.season} />
          <span className="text-sm text-tertiary">{inSet.length} gum{inSet.length === 1 ? 'a' : 'e'}</span>
        </div>
        <KeyValue
          items={[
            { label: 'Vozilo', value: set.vehicleId ? lk.reg(set.vehicleId) : 'Nije vezan' },
            { label: 'Proizvođač', value: String(set.attributes.brand || '—') },
            { label: 'Dimenzija', value: String(set.attributes.dimension || '—') },
            { label: 'Felne', value: String(set.attributes.rims || '—') },
            { label: 'Lokacija skladištenja', value: mounted ? 'Na vozilu' : String(set.attributes.storage || '—') },
            { label: 'Klijent', value: lk.customers.get(set.customerId)?.name },
          ]}
        />

        {canManage && (
          <div className="space-y-3 rounded-xl p-4 ring-1 ring-secondary ring-inset">
            <div className="text-xs font-semibold text-tertiary">Vozilo i montaža</div>
            <div className="flex flex-wrap gap-2">
              <Select inputSize="sm" value={linkTo} onChange={(e) => setLinkTo(e.target.value)} className="min-w-48 flex-1" aria-label="Vozilo za komplet">
                <option value="">{set.vehicleId ? '— vezati za drugo vozilo —' : '— izaberite vozilo —'}</option>
                {scope.vehicles.filter((v) => v.id !== set.vehicleId && v.customerId === set.customerId).map((v) => <option key={v.id} value={v.id}>{v.registration} – {v.name}</option>)}
              </Select>
              <Button size="sm" variant="outline" icon={Link2} disabled={!linkTo} onClick={() => { link(linkTo); setLinkTo(''); }}>Veži</Button>
              {set.vehicleId && <Button size="sm" variant="outline" icon={Unlink} onClick={() => link(null)}>Odveži</Button>}
            </div>
            {set.vehicleId && (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-secondary px-3 py-2">
                <span className="text-sm text-secondary">{mounted ? `Montiran na ${lk.reg(set.vehicleId)}` : `Demontiran · vezan za ${lk.reg(set.vehicleId)}`}</span>
                {mounted ? <Button size="sm" variant="outline" icon={ArrowDownToLine} onClick={() => doMount(set, false)}>Demontiraj</Button> : <Button size="sm" variant="primary" icon={ArrowUpFromLine} onClick={() => doMount(set, true)}>Montiraj</Button>}
              </div>
            )}
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <div className="text-xs font-semibold text-tertiary">Gume u kompletu</div>
            {canManage && <Button size="sm" variant="ghost" icon={Plus} onClick={() => setNewTire(true)}>Nova guma</Button>}
          </div>
          <ul className="divide-y divide-secondary rounded-xl ring-1 ring-secondary ring-inset">
            {inSet.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="w-16 shrink-0 text-xs font-semibold text-secondary">{String(t.attributes.position ?? '—')}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-primary">{t.name}</div>
                  <div className="truncate text-xs text-tertiary">{t.identifier} · {String(t.attributes.dimension ?? '')}</div>
                </div>
                <Tread tire={t} />
                {canManage && (
                  <Button size="icon-sm" variant="ghost" icon={X} aria-label={`Izvadi ${t.name} iz kompleta`} title="Izvadi iz kompleta (na lager)" onClick={() => { if (moveTires([t.id], null)) toast.success('Guma vraćena na lager', t.name); }} />
                )}
              </li>
            ))}
            {inSet.length === 0 && <li className="px-3 py-4 text-center text-sm text-tertiary">Komplet je prazan.</li>}
          </ul>
          {canManage && (stock.length > 0 || fromSets.length > 0) && (
            <div className="mt-2 flex gap-2">
              <Select inputSize="sm" value={addTire} onChange={(e) => setAddTire(e.target.value)} className="flex-1" aria-label="Guma za dodavanje">
                <option value="">— dodaj postojeću gumu —</option>
                {stock.length > 0 && <optgroup label="Na lageru">{stock.map((t) => <option key={t.id} value={t.id}>{t.name} · {String(t.attributes.dimension ?? '')} · {t.identifier}</option>)}</optgroup>}
                {sets.filter((s) => s.id !== set.id && fromSets.some((t) => t.setId === s.id)).map((s) => (
                  <optgroup key={s.id} label={`Iz kompleta: ${s.name}`}>
                    {fromSets.filter((t) => t.setId === s.id).map((t) => <option key={t.id} value={t.id}>{String(t.attributes.position ?? '')} · {t.name} · {t.identifier}</option>)}
                  </optgroup>
                ))}
              </Select>
              <Button size="sm" variant="primary" icon={ArrowRightLeft} disabled={!addTire} onClick={() => { const t = tires.find((x) => x.id === addTire); if (moveTires([addTire], set.id)) toast.success('Guma dodata u komplet', t?.name); setAddTire(''); }}>Dodaj</Button>
            </div>
          )}
        </div>

        <div>
          <div className="mb-2 text-xs font-semibold text-tertiary">Istorija kompleta</div>
          <History item={set} />
        </div>
      </div>
      <InventoryFormModal open={newTire} onClose={() => setNewTire(false)} category="tires" defaultSetId={set.id} />
    </Drawer>
  );
}

/* ------------------------------------------------------------------ */
/* Tire list                                                           */
/* ------------------------------------------------------------------ */

export function TiresList({ vehicleId }: { vehicleId?: string }) {
  const scope = useScope();
  const lk = useLookups();
  const { tires, sets } = useTireData();
  const moveTires = useDb((s) => s.moveTires);
  const [status, setStatus] = useState('');
  const [season, setSeason] = useState('');
  const [setFilter, setSetFilter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [moveTo, setMoveTo] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [edit, setEdit] = useState<InventoryItem | null | 'new'>(null);
  const setById = useMemo(() => new Map(sets.map((s) => [s.id, s])), [sets]);
  const canManage = scope.can('garage.manage');
  const rows = tires.filter((t) => (!vehicleId || t.vehicleId === vehicleId) && (!status || t.status === status) && (!season || t.attributes.season === season) && (!setFilter || (setFilter === '__none' ? !t.setId : t.setId === setFilter)));
  const open = tires.find((t) => t.id === openId) ?? null;
  const cols: Column<InventoryItem>[] = [
    { key: 'name', header: 'Guma', render: (t) => <div><div className="font-semibold text-primary">{t.name}</div><div className="font-mono text-xs text-tertiary">{t.identifier}</div></div>, sortValue: (t) => t.name },
    { key: 'set', header: 'Komplet', render: (t) => { const s = t.setId ? setById.get(t.setId) : null; return s ? <span className="inline-flex items-center gap-1.5"><span className={cn('size-2 rounded-full', s.attributes.season === 'Zimski' ? 'bg-utility-blue-500' : s.attributes.season === 'Letnji' ? 'bg-utility-amber-500' : 'bg-utility-green-500')} aria-hidden />{s.name}</span> : <span className="text-quaternary">—</span>; }, sortValue: (t) => (t.setId ? setById.get(t.setId)?.name : '') ?? '' },
    ...(!vehicleId ? [{ key: 'veh', header: 'Vozilo', render: (t: InventoryItem) => (t.vehicleId ? <b className="font-semibold">{lk.reg(t.vehicleId)}</b> : <span className="text-quaternary">—</span>), sortValue: (t: InventoryItem) => lk.reg(t.vehicleId), hideOnMobile: true }] : []),
    { key: 'dim', header: 'Dimenzija', render: (t) => String(t.attributes.dimension ?? '—'), sortValue: (t) => String(t.attributes.dimension ?? ''), hideOnMobile: true },
    { key: 'pos', header: 'Pozicija', render: (t) => String(t.attributes.position ?? '—'), sortValue: (t) => String(t.attributes.position ?? ''), hideOnMobile: true },
    { key: 'season', header: 'Sezona', render: (t) => <SeasonBadge season={t.attributes.season} />, sortValue: (t) => String(t.attributes.season ?? ''), hideOnMobile: true },
    { key: 'tread', header: 'Šara', render: (t) => <Tread tire={t} />, sortValue: (t) => Number(t.attributes.treadDepth ?? 0), align: 'right' },
    { key: 'status', header: 'Status', render: (t) => <StatusBadge status={t.status} />, sortValue: (t) => t.status },
  ];
  const moveSelected = (target: string | null) => {
    if (!selected.length) return;
    if (moveTires(selected, target)) {
      toast.success(target ? 'Gume premeštene u komplet' : 'Gume vraćene na lager', target ? `${selected.length} → ${setById.get(target)?.name}` : `${selected.length} gum(a)`);
      setSelected([]);
      setMoveTo('');
    }
  };
  return (
    <>
      <DataTable
        rows={rows}
        columns={cols}
        rowKey={(t) => t.id}
        onRowClick={(t) => setOpenId(t.id)}
        selectedKey={openId}
        selection={canManage ? { selected, onChange: setSelected } : undefined}
        searchText={(t) => `${t.name} ${t.identifier} ${lk.reg(t.vehicleId)} ${t.setId ? setById.get(t.setId)?.name : ''} ${Object.values(t.attributes).join(' ')}`}
        searchPlaceholder="Guma, DOT, komplet, registracija…"
        pageSize={vehicleId ? 8 : 15}
        dense
        toolbar={
          <>
            <Select inputSize="sm" value={status} onChange={(e) => setStatus(e.target.value)} className="w-36!" aria-label="Status gume">
              <option value="">Svi statusi</option>
              {['mounted', 'stored', 'stock', 'disposed'].map((s) => <option key={s} value={s}>{INVENTORY_STATUS_LABELS[s]?.label}</option>)}
            </Select>
            <Select inputSize="sm" value={season} onChange={(e) => setSeason(e.target.value)} className="w-36!" aria-label="Sezona gume">
              <option value="">Sve sezone</option>
              {['Letnja', 'Zimska', 'Celogodišnja'].map((s) => <option key={s}>{s}</option>)}
            </Select>
            {!vehicleId && (
              <Select inputSize="sm" value={setFilter} onChange={(e) => setSetFilter(e.target.value)} className="w-48!" aria-label="Komplet">
                <option value="">Svi kompleti</option>
                <option value="__none">Bez kompleta</option>
                {sets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            )}
            {canManage && <Button size="sm" variant="primary" icon={Plus} className="ml-auto" onClick={() => setEdit('new')}>Nova guma</Button>}
          </>
        }
        footer={
          canManage && selected.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <span className="text-sm font-medium text-secondary">Izabrano: {selected.length}</span>
              <Select inputSize="sm" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className="w-64!" aria-label="Ciljni komplet">
                <option value="">— premesti u komplet —</option>
                {sets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <Button size="sm" variant="primary" icon={ArrowRightLeft} disabled={!moveTo} onClick={() => moveSelected(moveTo)}>Premesti</Button>
              <Button size="sm" variant="outline" icon={Warehouse} onClick={() => moveSelected(null)}>Izvadi iz kompleta</Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Poništi izbor</Button>
            </div>
          ) : undefined
        }
      />
      <TireDrawer tire={open} onClose={() => setOpenId(null)} onEdit={(t) => setEdit(t)} />
      <InventoryFormModal open={edit !== null} onClose={() => setEdit(null)} category="tires" item={edit === 'new' ? null : edit} />
    </>
  );
}

export function TireDrawer({ tire, onClose, onEdit }: { tire: InventoryItem | null; onClose: () => void; onEdit: (t: InventoryItem) => void }) {
  const scope = useScope();
  const lk = useLookups();
  const { sets } = useTireData();
  const moveTires = useDb((s) => s.moveTires);
  const patch = useDb((s) => s.patch);
  const remove = useDb((s) => s.remove);
  const [moveTo, setMoveTo] = useState('');
  useEffect(() => setMoveTo(''), [tire?.id]);
  if (!tire) return null;
  const set = tire.setId ? sets.find((s) => s.id === tire.setId) : null;
  const canManage = scope.can('garage.manage');
  return (
    <Drawer
      open
      onClose={onClose}
      title={tire.name}
      subtitle={`Guma · ${tire.identifier}`}
      width="md"
      footer={
        canManage && (
          <>
            <Button variant="ghost" icon={Trash2} className="mr-auto text-error-primary" onClick={async () => {
              if (await confirmDialog({ title: `Obrisati „${tire.name}”?`, description: 'Guma i njena istorija biće trajno uklonjeni iz evidencije.', confirmLabel: 'Obriši' })) {
                if (remove('inventory', tire.id, 'garage.manage', `Obrisana guma „${tire.name}”`)) { toast.success('Guma obrisana'); onClose(); }
              }
            }}>Obriši</Button>
            <Button variant="primary" icon={Pencil} onClick={() => onEdit(tire)}>Izmeni</Button>
          </>
        )
      }
    >
      <div className="space-y-6 p-5">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl bg-utility-neutral-700 text-white"><CircleDot size={20} /></div>
          <div className="flex flex-1 flex-wrap gap-2"><StatusBadge status={tire.status} /><SeasonBadge season={tire.attributes.season} /></div>
        </div>
        <KeyValue
          items={[
            { label: 'DOT / identifikator', value: <span className="font-mono">{tire.identifier}</span> },
            { label: 'Komplet', value: set ? set.name : 'Bez kompleta' },
            { label: 'Vozilo', value: tire.vehicleId ? lk.reg(tire.vehicleId) : '—' },
            { label: 'Pozicija', value: String(tire.attributes.position ?? '—') },
            { label: 'Proizvođač', value: String(tire.attributes.brand ?? '—') },
            { label: 'Dimenzija', value: String(tire.attributes.dimension ?? '—') },
            { label: 'Dubina šare', value: <Tread tire={tire} /> },
            { label: 'Pređeno', value: tire.attributes.km != null ? `${fmtNum(Number(tire.attributes.km), 0)} km` : '—' },
            { label: 'Uneto', value: fmtDate(tire.createdAt) },
          ]}
        />
        {canManage && (
          <div className="space-y-2 rounded-xl p-4 ring-1 ring-secondary ring-inset">
            <div className="text-xs font-semibold text-tertiary">Komplet</div>
            <div className="flex flex-wrap gap-2">
              <Select inputSize="sm" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className="min-w-48 flex-1" aria-label="Komplet za gumu">
                <option value="">{set ? '— premesti u drugi komplet —' : '— dodaj u komplet —'}</option>
                {sets.filter((s) => s.id !== tire.setId && s.customerId === tire.customerId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <Button size="sm" variant="primary" icon={ArrowRightLeft} disabled={!moveTo} onClick={() => { if (moveTires([tire.id], moveTo)) toast.success('Guma premeštena', sets.find((s) => s.id === moveTo)?.name); setMoveTo(''); }}>Premesti</Button>
              {set && <Button size="sm" variant="outline" icon={Warehouse} onClick={() => { if (moveTires([tire.id], null)) toast.success('Guma vraćena na lager', tire.name); }}>Na lager</Button>}
            </div>
            {!set && (
              <div className="pt-1">
                {tire.status === 'disposed'
                  ? <Button size="sm" variant="ghost" onClick={() => patch('inventory', tire.id, { status: 'stock' }, 'garage.manage', `Guma „${tire.name}” vraćena na lager`)}>Vrati na lager</Button>
                  : <Button size="sm" variant="ghost" className="text-error-primary" onClick={() => patch('inventory', tire.id, { status: 'disposed', history: [...tire.history, { date: new Date().toISOString(), action: 'updated', vehicleId: null, note: 'Guma otpisana', user: scope.user?.name ?? '' }] }, 'garage.manage', `Guma „${tire.name}” otpisana`)}>Otpiši gumu</Button>}
              </div>
            )}
          </div>
        )}
        <div>
          <div className="mb-2 text-xs font-semibold text-tertiary">Istorija</div>
          <History item={tire} />
        </div>
      </div>
    </Drawer>
  );
}
