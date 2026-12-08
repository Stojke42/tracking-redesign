import { useMemo, useState } from 'react';
import { ArrowRight, BellRing, CalendarClock, CheckCircle2, Plus, RefreshCcw, Send, Snowflake, Sun, Wrench, X } from 'lucide-react';
import { Badge, Button, DataTable, Field, Input, Modal, Segmented, Select, StatCard, cn, type Column } from '@/components/ui';
import { useDb } from '@/store/db';
import { useLookups, useScope } from '@/hooks/useScope';
import { confirmDialog, toast } from '@/store/toast';
import { fmtDate, fmtDateTime, fmtMoney, uid } from '@/lib/format';
import { SeasonBadge } from '@/components/forms/TireComponents';
import type { InventoryItem, ServiceProvider, TireChange } from '@/types';

type View = 'planned' | 'done' | 'all';
const DAY = 86400000;

/** "2026-12-10T09:00" for <input type="datetime-local"> in local time. */
const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const tomorrowAt9 = () => {
  const d = new Date(Date.now() + DAY);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
};

function useTireChangeData() {
  const scope = useScope();
  const db = useDb((s) => s.db);
  return useMemo(() => {
    const vehicleIds = scope.vehicleIds;
    const changes = db.tireChanges.filter((c) => vehicleIds.has(c.vehicleId));
    const sets = db.inventory.filter((i) => i.category === 'tire_sets' && scope.customerIds.has(i.customerId));
    const tireShops = db.serviceProviders.filter((p) => scope.customerIds.has(p.customerId) && p.kinds.includes('tires'));
    return { changes, sets, tireShops, providers: db.serviceProviders };
  }, [db, scope.vehicleIds, scope.customerIds]);
}

/** Sets a change may mount on the vehicle: its own sets that are not on it now, plus spare sets of the same client. */
const candidateSets = (sets: InventoryItem[], vehicleId: string, customerId: string) =>
  sets.filter((s) => s.status !== 'mounted' && (s.vehicleId === vehicleId || (!s.vehicleId && s.customerId === customerId)));

function statusOf(c: TireChange) {
  if (c.status === 'done') return { label: 'Izvršeno', tone: 'green' as const };
  if (c.status === 'cancelled') return { label: 'Otkazano', tone: 'slate' as const };
  if (c.scheduledAt && new Date(c.scheduledAt).getTime() < Date.now()) return { label: 'Kasni', tone: 'red' as const };
  if (!c.scheduledAt) return { label: 'Nije zakazano', tone: 'amber' as const };
  return { label: 'Zakazano', tone: 'blue' as const };
}

export function TireChangesView({ vehicleId }: { vehicleId?: string }) {
  const scope = useScope();
  const lk = useLookups();
  const { changes, sets, tireShops } = useTireChangeData();
  const upsert = useDb((s) => s.upsert);
  const perform = useDb((s) => s.performTireChange);
  const notify = useDb((s) => s.notifyTireChange);
  const canManage = scope.can('garage.manage');
  const [view, setView] = useState<View>('planned');
  const [newOpen, setNewOpen] = useState(false);
  const [seasonOpen, setSeasonOpen] = useState(false);

  const own = changes.filter((c) => !vehicleId || c.vehicleId === vehicleId);
  const rows = own
    .filter((c) => (view === 'planned' ? c.status === 'planned' : view === 'done' ? c.status !== 'planned' : true))
    .sort((a, b) => (view === 'planned' ? (a.scheduledAt ?? '9').localeCompare(b.scheduledAt ?? '9') : (b.completedAt ?? b.scheduledAt ?? '').localeCompare(a.completedAt ?? a.scheduledAt ?? '')));
  const planned = own.filter((c) => c.status === 'planned');
  const late = planned.filter((c) => c.scheduledAt && new Date(c.scheduledAt).getTime() < Date.now()).length;
  const yearAgo = Date.now() - 365 * DAY;
  const doneYear = own.filter((c) => c.status === 'done' && c.completedAt && new Date(c.completedAt).getTime() >= yearAgo);
  const costYear = doneYear.reduce((s, c) => s + (c.cost ?? 0), 0);

  const save = (c: TireChange, patch: Partial<TireChange>) => upsert('tireChanges', { ...c, ...patch }, 'garage.manage');
  const setName = (id: string | null) => sets.find((s) => s.id === id);

  const run = async (c: TireChange) => {
    const v = lk.vehicles.get(c.vehicleId);
    const to = setName(c.toSetId);
    const from = setName(c.fromSetId);
    if (!to) return toast.error('Zamena nije moguća', 'Izaberite komplet koji se montira.');
    const ok = await confirmDialog({
      title: `Izvršiti zamenu guma na ${v?.registration}?`,
      description: `Montira se „${to.name}”${from ? `, a „${from.name}” se demontira i ostaje na čuvanju${c.providerId ? ` u servisu ${tireShops.find((p) => p.id === c.providerId)?.name ?? ''}` : ''}` : ''}.`,
      confirmLabel: 'Izvrši zamenu',
    });
    if (ok && perform(c.id)) toast.success('Zamena guma je izvršena', `${v?.registration} – montiran ${to.name}`);
  };
  const send = (c: TireChange) => {
    const name = notify(c.id);
    if (name) toast.success('Obaveštenje je poslato', `${name} – ${lk.vehicles.get(c.vehicleId)?.registration}, ${fmtDateTime(c.scheduledAt)}`);
  };
  const cancel = async (c: TireChange) => {
    if (await confirmDialog({ title: 'Otkazati zamenu guma?', description: `${lk.vehicles.get(c.vehicleId)?.registration} – zapis ostaje u istoriji kao otkazan.`, confirmLabel: 'Otkaži zamenu', tone: 'danger' }))
      upsert('tireChanges', { ...c, status: 'cancelled' }, 'garage.manage', `Otkazana zamena guma (${lk.vehicles.get(c.vehicleId)?.registration})`);
  };

  const editable = (c: TireChange) => canManage && c.status === 'planned';
  const cols: Column<TireChange>[] = [
    ...(!vehicleId
      ? [
          {
            key: 'veh',
            header: 'Vozilo',
            render: (c: TireChange) => {
              const v = lk.vehicles.get(c.vehicleId);
              return (
                <div>
                  <div className="font-semibold text-primary">{v?.registration}</div>
                  <div className="max-w-36 text-xs text-tertiary">Zadužen: {lk.empName(v?.defaultDriverId ?? null)}</div>
                </div>
              );
            },
            sortValue: (c: TireChange) => lk.reg(c.vehicleId),
          },
        ]
      : []),
    {
      key: 'provider',
      header: 'Servis (mesto zamene)',
      render: (c) => {
        const v = lk.vehicles.get(c.vehicleId);
        const shops = tireShops.filter((p) => p.customerId === v?.customerId && (p.active || p.id === c.providerId));
        if (!editable(c)) return <ProviderCell p={tireShops.find((p) => p.id === c.providerId)} />;
        return (
          <Select inputSize="sm" value={c.providerId ?? ''} onChange={(e) => save(c, { providerId: e.target.value || null })} aria-label="Servis" className="w-40">
            <option value="">— izaberite servis —</option>
            {shops.map((p) => <option key={p.id} value={p.id}>{p.name}{p.city ? ` – ${p.city}` : ''}</option>)}
          </Select>
        );
      },
      sortValue: (c) => tireShops.find((p) => p.id === c.providerId)?.name ?? '',
    },
    {
      key: 'sets',
      header: 'Skida se → montira se',
      render: (c) => {
        const v = lk.vehicles.get(c.vehicleId);
        const from = setName(c.fromSetId);
        const to = setName(c.toSetId);
        if (!editable(c) || !v)
          return (
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <SetLabel s={from} />
              <ArrowRight size={14} className="text-fg-quaternary" aria-hidden />
              <SetLabel s={to} />
            </div>
          );
        const own = sets.filter((s) => s.vehicleId === v.id);
        const cand = candidateSets(sets, v.id, v.customerId);
        return (
          <div className="flex flex-col items-start gap-1">
            <Select inputSize="sm" value={c.fromSetId ?? ''} onChange={(e) => save(c, { fromSetId: e.target.value || null })} aria-label="Komplet koji se skida" className="w-40">
              <option value="">— nema montiran —</option>
              {own.map((s) => <option key={s.id} value={s.id}>{s.attributes.season} · {s.status === 'mounted' ? 'montiran' : 'demontiran'}</option>)}
            </Select>
            <span className="inline-flex items-center gap-1 pl-1 text-xs text-tertiary"><ArrowRight size={12} className="rotate-90" aria-hidden />montira se</span>
            <Select inputSize="sm" value={c.toSetId ?? ''} onChange={(e) => save(c, { toSetId: e.target.value || null })} aria-label="Komplet koji se montira" className="w-40">
              <option value="">— izaberite komplet —</option>
              {cand.map((s) => <option key={s.id} value={s.id}>{s.attributes.season} · {s.vehicleId ? s.identifier : `rezervni: ${s.name}`}</option>)}
            </Select>
          </div>
        );
      },
    },
    {
      key: 'when',
      header: 'Zakazano · cena',
      render: (c) =>
        editable(c) ? (
          <div className="flex flex-col gap-1">
            <Input inputSize="sm" type="datetime-local" value={toLocalInput(c.scheduledAt)} onChange={(e) => save(c, { scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : null })} aria-label="Datum i vreme zamene" className="w-44" />
            <div className="flex items-center gap-1.5">
              <Input inputSize="sm" type="number" min={0} step={100} value={c.cost ?? ''} onChange={(e) => save(c, { cost: e.target.value === '' ? null : Number(e.target.value) })} aria-label="Cena zamene (RSD)" placeholder="cena" className="w-28 text-right" />
              <span className="text-xs text-tertiary">RSD</span>
            </div>
          </div>
        ) : (
          <div className="whitespace-nowrap text-sm">
            {fmtDateTime(c.completedAt ?? c.scheduledAt)}
            <div className="text-xs text-tertiary">{c.cost ? fmtMoney(c.cost) : '—'}</div>
          </div>
        ),
      sortValue: (c) => c.completedAt ?? c.scheduledAt ?? '',
    },
    {
      key: 'notify',
      header: 'Obaveštenje',
      render: (c) => {
        const v = lk.vehicles.get(c.vehicleId);
        const sent = c.notifiedAt ? (
          <div className="text-xs">
            <div className="inline-flex items-center gap-1 font-medium text-green-700 dark:text-green-400"><CheckCircle2 size={12} />Poslato</div>
            <div className="text-tertiary">{fmtDate(c.notifiedAt)}</div>
            <div className="max-w-32 text-tertiary">{lk.empName(c.notifiedEmployeeId)}</div>
          </div>
        ) : null;
        if (c.status !== 'planned') return sent ?? <span className="text-slate-300">—</span>;
        const noEmp = !v?.defaultDriverId;
        return (
          <div className="flex flex-col items-start gap-1">
            {sent}
            {canManage && (
              <Button
                size="sm"
                variant={c.notifiedAt ? 'ghost' : 'outline'}
                icon={c.notifiedAt ? RefreshCcw : Send}
                disabled={noEmp || !c.scheduledAt}
                title={noEmp ? 'Vozilo nema zaduženog zaposlenog' : !c.scheduledAt ? 'Najpre unesite datum zamene' : `Šalje se: ${lk.empName(v!.defaultDriverId)}`}
                onClick={() => send(c)}
                aria-label={c.notifiedAt ? 'Pošalji obaveštenje ponovo' : 'Pošalji obaveštenje zaduženom zaposlenom'}
              >
                {c.notifiedAt ? 'Ponovo' : 'Pošalji'}
              </Button>
            )}
          </div>
        );
      },
    },
    {
      key: 'act',
      header: 'Status',
      render: (c) => {
        const st = statusOf(c);
        return (
          <div className="flex flex-col items-start gap-1.5">
            <Badge tone={st.tone} dot>{st.label}</Badge>
            {c.status === 'done' && c.completedBy && <span className="text-xs text-tertiary">{c.completedBy}</span>}
            {editable(c) && (
              <div className="flex flex-col items-start gap-1 whitespace-nowrap">
                <Button size="sm" variant="primary" icon={Wrench} onClick={() => run(c)} disabled={!c.toSetId}>Izvrši zamenu</Button>
                <Button size="sm" variant="ghost" icon={X} onClick={() => cancel(c)} title="Otkaži zamenu">Otkaži</Button>
              </div>
            )}
          </div>
        );
      },
      sortValue: (c) => statusOf(c).label,
    },
  ];

  return (
    <div className="space-y-4">
      {!vehicleId && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard icon={CalendarClock} label="Zakazane zamene" value={planned.length} tone="blue" onClick={() => setView('planned')} />
          <StatCard icon={BellRing} label="Kasni" value={late} tone="red" onClick={() => setView('planned')} />
          <StatCard icon={CheckCircle2} label="Izvršeno (12 meseci)" value={doneYear.length} tone="green" onClick={() => setView('done')} />
          <StatCard icon={Wrench} label="Trošak zamena (12 meseci)" value={fmtMoney(costYear)} tone="violet" />
        </div>
      )}
      <DataTable
        rows={rows}
        columns={cols}
        rowKey={(c) => c.id}
        dense
        pageSize={vehicleId ? 8 : 15}
        searchText={(c) => `${lk.reg(c.vehicleId)} ${tireShops.find((p) => p.id === c.providerId)?.name ?? ''} ${setName(c.fromSetId)?.name ?? ''} ${setName(c.toSetId)?.name ?? ''}`}
        searchPlaceholder="Vozilo, servis, komplet…"
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<View> value={view} onChange={setView} options={[{ id: 'planned', label: `Zakazane (${planned.length})` }, { id: 'done', label: 'Istorija' }, { id: 'all', label: 'Sve' }]} />
            {canManage && <Button size="sm" variant="outline" icon={Plus} onClick={() => setNewOpen(true)}>Nova zamena</Button>}
            {canManage && !vehicleId && <Button size="sm" variant="outline" icon={Snowflake} onClick={() => setSeasonOpen(true)}>Sezonska zamena</Button>}
          </div>
        }
        empty={<div className="py-8 text-center text-sm text-tertiary">{view === 'planned' ? 'Nema zakazanih zamena guma.' : 'Nema zapisa.'}</div>}
      />
      <NewChangeModal open={newOpen} onClose={() => setNewOpen(false)} vehicleId={vehicleId} />
      <SeasonalModal open={seasonOpen} onClose={() => setSeasonOpen(false)} />
    </div>
  );
}

function SetLabel({ s }: { s: InventoryItem | undefined }) {
  if (!s) return <span className="text-tertiary">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5" title={s.name}>
      <SeasonBadge season={String(s.attributes.season ?? '')} />
      <span className="font-mono text-xs text-tertiary">{s.identifier}</span>
    </span>
  );
}

function ProviderCell({ p }: { p: ServiceProvider | undefined }) {
  if (!p) return <span className="text-slate-300">—</span>;
  return (
    <div>
      <div className="font-medium text-primary">{p.name}</div>
      <div className="text-xs text-tertiary">{[p.city, p.phone].filter(Boolean).join(' · ')}</div>
    </div>
  );
}

/** Builds a planned change for a vehicle with sensible defaults. */
function draftFor(vehicleId: string, customerId: string, sets: InventoryItem[], shops: ServiceProvider[], targetSeason?: string): TireChange {
  const mounted = sets.find((s) => s.vehicleId === vehicleId && s.status === 'mounted');
  const cand = candidateSets(sets, vehicleId, customerId).filter((s) => s.vehicleId === vehicleId);
  const to = (targetSeason ? cand.find((s) => s.attributes.season === targetSeason) : null) ?? cand.find((s) => s.attributes.season !== mounted?.attributes.season) ?? cand[0];
  return {
    id: uid('tc'), customerId, vehicleId, providerId: shops.find((p) => p.customerId === customerId && p.active)?.id ?? null, fromSetId: mounted?.id ?? null, toSetId: to?.id ?? null,
    scheduledAt: tomorrowAt9(), status: 'planned', notifiedAt: null, notifiedEmployeeId: null, completedAt: null, completedBy: null, cost: null, notes: '', createdAt: new Date().toISOString(),
  };
}

function NewChangeModal({ open, onClose, vehicleId }: { open: boolean; onClose: () => void; vehicleId?: string }) {
  const scope = useScope();
  const { sets, tireShops, changes } = useTireChangeData();
  const upsert = useDb((s) => s.upsert);
  const [veh, setVeh] = useState('');
  const vid = vehicleId ?? veh;
  const v = scope.vehicles.find((x) => x.id === vid);
  const hasOpen = changes.some((c) => c.vehicleId === vid && c.status === 'planned');
  const create = () => {
    if (!v) return;
    const d = draftFor(v.id, v.customerId, sets, tireShops);
    if (upsert('tireChanges', d, 'garage.manage', `Zakazana zamena guma (${v.registration})`)) {
      toast.success('Zamena je dodata', `${v.registration} – podesite servis, komplete i termin u tabeli.`);
      setVeh('');
      onClose();
    }
  };
  return (
    <Modal open={open} onClose={onClose} icon={Plus} title="Nova zamena guma" subtitle="Red se dodaje u tabelu zakazanih zamena; servis, komplete, termin i cenu menjate direktno u tabeli." footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" disabled={!v} onClick={create}>Dodaj zamenu</Button></>}>
      {vehicleId ? (
        <p className="text-sm text-secondary">Vozilo: <b>{v?.registration}</b></p>
      ) : (
        <Field label="Vozilo" required hint={hasOpen ? 'Za ovo vozilo već postoji zakazana zamena.' : undefined}>
          <Select value={veh} onChange={(e) => setVeh(e.target.value)}>
            <option value="">— izaberite vozilo —</option>
            {scope.vehicles.map((x) => <option key={x.id} value={x.id}>{x.registration} – {x.name}</option>)}
          </Select>
        </Field>
      )}
    </Modal>
  );
}

/** Plans a change for every vehicle that has a set of the target season in storage and a different set on. */
function SeasonalModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const scope = useScope();
  const { sets, tireShops, changes } = useTireChangeData();
  const importRecords = useDb((s) => s.importRecords);
  const [season, setSeason] = useState<'Zimski' | 'Letnji'>(new Date().getMonth() >= 8 || new Date().getMonth() <= 1 ? 'Zimski' : 'Letnji');
  const [date, setDate] = useState(() => toLocalInput(tomorrowAt9()));
  const eligible = scope.vehicles.filter((v) => {
    const mounted = sets.find((s) => s.vehicleId === v.id && s.status === 'mounted');
    const target = sets.find((s) => s.vehicleId === v.id && s.status !== 'mounted' && s.attributes.season === season);
    return target && mounted?.attributes.season !== season && !changes.some((c) => c.vehicleId === v.id && c.status === 'planned');
  });
  const create = () => {
    const at = date ? new Date(date).toISOString() : null;
    const drafts = eligible.map((v) => ({ ...draftFor(v.id, v.customerId, sets, tireShops, season), scheduledAt: at }));
    const n = importRecords('tireChanges', drafts, 'garage.manage', `Zakazana sezonska zamena guma – ${season.toLowerCase()} kompleti`);
    if (n) {
      toast.success(`Zakazano ${n} zamena`, 'Termine po vozilu možete pomeriti u tabeli, pa poslati obaveštenja.');
      onClose();
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={season === 'Zimski' ? Snowflake : Sun}
      title="Sezonska zamena guma"
      subtitle="Zakazuje zamenu za sva vozila koja imaju komplet izabrane sezone na čuvanju, a na sebi drugi komplet"
      footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" disabled={!eligible.length} onClick={create}>Zakaži {eligible.length} zamena</Button></>}
    >
      <div className="space-y-4">
        <Field label="Montira se">
          <Segmented<'Zimski' | 'Letnji'> value={season} onChange={setSeason} options={[{ id: 'Zimski', label: 'Zimski kompleti', icon: Snowflake }, { id: 'Letnji', label: 'Letnji kompleti', icon: Sun }]} />
        </Field>
        <Field label="Početni termin" hint="Isti za sve; posle ga menjate po vozilu"><Input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <div className={cn('rounded-lg p-3 text-sm', eligible.length ? 'bg-secondary text-secondary' : 'bg-secondary text-tertiary')}>
          {eligible.length ? (
            <>
              <b>{eligible.length} vozila</b>: {eligible.slice(0, 12).map((v) => v.registration).join(', ')}
              {eligible.length > 12 ? ` i još ${eligible.length - 12}` : ''}
            </>
          ) : (
            'Nema vozila kojima treba ova zamena (ili je već zakazana).'
          )}
        </div>
      </div>
    </Modal>
  );
}
