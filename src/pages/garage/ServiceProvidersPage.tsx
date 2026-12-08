import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { format, subDays } from 'date-fns';
import { Building2, Plus, Receipt, Store } from 'lucide-react';
import { Badge, Button, Card, CardHeader, DataTable, DateRangePicker, Drawer, Field, Input, Modal, PageHeader, Select, Switch, Tabs, Textarea, cn, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { ExportMenu } from '@/components/tracking/RouteTable';
import { useLookups, useScope } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { useSession } from '@/store/session';
import { confirmDialog, toast } from '@/store/toast';
import { exportRows, type ExportColumn } from '@/lib/export';
import { fmtDate, fmtMoney, fmtNum, uid } from '@/lib/format';
import type { Database, ServiceKind, ServiceProvider } from '@/types';

export const PROVIDERS_CATEGORY = { id: 'service_providers', label: 'Servisi (šifarnik)', icon: Building2, color: '#0d9488', description: 'Šifarnik servisa, vulkanizera i izvođača – i koliko je kome plaćeno' };

export const SERVICE_KIND_LABELS: Record<ServiceKind, string> = {
  service: 'Servis',
  repair: 'Popravke / kvarovi',
  tires: 'Gume (vulkanizer)',
  fire: 'PP aparati',
  branding: 'Brendiranje',
  other: 'Ostalo',
};

/** What was paid to a provider: one row per service, repair, tire change, PP inspection or branding job. */
export type CostSource = 'service' | 'repair' | 'tires' | 'fire' | 'branding';
export const COST_SOURCE_LABELS: Record<CostSource, string> = { service: 'Servisi', repair: 'Popravke kvarova', tires: 'Zamene guma', fire: 'Pregledi PP aparata', branding: 'Brendiranje' };
const COST_SOURCE_SHORT: Record<CostSource, string> = { service: 'Servisi', repair: 'Kvarovi', tires: 'Gume', fire: 'PP aparati', branding: 'Brend.' };
export interface ProviderCost {
  providerId: string;
  source: CostSource;
  date: string;
  amount: number;
  vehicleId: string | null;
  description: string;
}

export function providerCosts(db: Database, vehicleIds: Set<string>, customerIds: Set<string>): ProviderCost[] {
  const out: ProviderCost[] = [];
  const inScope = (vehicleId: string | null, customerId: string) => (vehicleId ? vehicleIds.has(vehicleId) : customerIds.has(customerId));
  const MAP: Partial<Record<string, { source: CostSource; amount: string; date: string }>> = {
    service_records: { source: 'service', amount: 'cost', date: 'date' },
    defects: { source: 'repair', amount: 'repairCost', date: 'repairedAt' },
    fire_equipment: { source: 'fire', amount: 'inspectionCost', date: 'lastInspection' },
    branding: { source: 'branding', amount: 'cost', date: 'appliedAt' },
  };
  for (const i of db.inventory) {
    const m = MAP[i.category];
    if (!m || !inScope(i.vehicleId, i.customerId)) continue;
    const pid = i.attributes.providerId;
    const amount = Number(i.attributes[m.amount]);
    const date = i.attributes[m.date];
    if (!pid || !amount || typeof date !== 'string') continue;
    out.push({ providerId: String(pid), source: m.source, date, amount, vehicleId: i.vehicleId, description: i.name });
  }
  for (const c of db.tireChanges) {
    if (c.status !== 'done' || !c.providerId || !c.cost || !c.completedAt || !vehicleIds.has(c.vehicleId)) continue;
    const to = db.inventory.find((x) => x.id === c.toSetId);
    out.push({ providerId: c.providerId, source: 'tires', date: c.completedAt, amount: c.cost, vehicleId: c.vehicleId, description: `Zamena guma${to ? ` – montiran ${String(to.attributes.season ?? '').toLowerCase()} komplet` : ''}` });
  }
  return out;
}

export function ServiceProvidersPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'report' ? 'report' : 'list';
  return (
    <PageContainer>
      <PageHeader icon={PROVIDERS_CATEGORY.icon} title="Servisi i izvođači" subtitle="Šifarnik servisa koji se koristi kod servisa, kvarova, zamene guma, PP pregleda i brendiranja" breadcrumb="Garaža" />
      <Tabs className="mb-5" value={tab} onChange={(t) => setParams(t === 'report' ? { tab: 'report' } : {}, { replace: true })} tabs={[{ id: 'list', label: 'Šifarnik servisa' }, { id: 'report', label: 'Troškovi po servisu' }]} />
      {tab === 'list' ? <ProvidersList /> : <ProviderCostReport />}
    </PageContainer>
  );
}

function ProvidersList() {
  const scope = useScope();
  const lk = useLookups();
  const db = useDb((s) => s.db);
  const [kind, setKind] = useState('');
  const [edit, setEdit] = useState<ServiceProvider | 'new' | null>(null);
  const providers = db.serviceProviders.filter((p) => scope.customerIds.has(p.customerId) && (!kind || p.kinds.includes(kind as ServiceKind)));
  const yearAgo = subDays(new Date(), 365).toISOString();
  const costs = useMemo(() => providerCosts(db, scope.vehicleIds, scope.customerIds), [db, scope.vehicleIds, scope.customerIds]);
  const paid = useMemo(() => {
    const m = new Map<string, { total: number; count: number }>();
    for (const c of costs) if (c.date >= yearAgo) {
      const x = m.get(c.providerId) ?? { total: 0, count: 0 };
      x.total += c.amount;
      x.count++;
      m.set(c.providerId, x);
    }
    return m;
  }, [costs, yearAgo]);
  const cols: Column<ServiceProvider>[] = [
    { key: 'name', header: 'Naziv', render: (p) => <div><div className="font-semibold text-primary">{p.name}</div>{p.contactPerson && <div className="text-xs text-tertiary">{p.contactPerson}</div>}</div>, sortValue: (p) => p.name },
    { key: 'kinds', header: 'Vrsta usluga', render: (p) => <div className="flex flex-wrap gap-1">{p.kinds.map((k) => <Badge key={k} tone={k === 'tires' ? 'blue' : k === 'repair' ? 'amber' : k === 'service' ? 'violet' : 'slate'}>{SERVICE_KIND_LABELS[k]}</Badge>)}</div> },
    { key: 'addr', header: 'Adresa', render: (p) => <div className="text-sm">{p.address}{p.city ? <div className="text-xs text-tertiary">{p.city}</div> : null}</div>, sortValue: (p) => p.city, hideOnMobile: true },
    { key: 'contact', header: 'Kontakt', render: (p) => <div className="text-sm">{p.phone}<div className="text-xs text-tertiary">{p.email}</div></div>, hideOnMobile: true },
    ...(scope.customers.length > 1 ? [{ key: 'cust', header: 'Klijent', render: (p: ServiceProvider) => lk.customers.get(p.customerId)?.name, hideOnMobile: true }] : []),
    { key: 'paid', header: 'Plaćeno (12 mes.)', align: 'right', render: (p) => { const x = paid.get(p.id); return x ? <div><div className="font-semibold tabular-nums">{fmtMoney(x.total)}</div><div className="text-xs text-tertiary">{x.count} stavki</div></div> : <span className="text-slate-300">—</span>; }, sortValue: (p) => paid.get(p.id)?.total ?? 0 },
    { key: 'st', header: 'Status', render: (p) => <Badge tone={p.active ? 'green' : 'slate'} dot>{p.active ? 'Aktivan' : 'Neaktivan'}</Badge>, sortValue: (p) => (p.active ? 0 : 1) },
  ];
  return (
    <>
      <DataTable
        rows={providers}
        columns={cols}
        rowKey={(p) => p.id}
        onRowClick={(p) => scope.can('garage.manage') && setEdit(p)}
        searchText={(p) => `${p.name} ${p.city} ${p.address} ${p.phone} ${p.email} ${p.contactPerson} ${p.taxId}`}
        searchPlaceholder="Naziv, grad, telefon, PIB…"
        initialSort={{ key: 'paid', dir: 'desc' }}
        toolbar={
          <div className="flex flex-wrap gap-2">
            <Select inputSize="sm" value={kind} onChange={(e) => setKind(e.target.value)} className="w-48!">
              <option value="">Sve vrste usluga</option>
              {(Object.keys(SERVICE_KIND_LABELS) as ServiceKind[]).map((k) => <option key={k} value={k}>{SERVICE_KIND_LABELS[k]}</option>)}
            </Select>
            {scope.can('garage.manage') && <Button size="sm" variant="primary" icon={Plus} onClick={() => setEdit('new')}>Novi servis</Button>}
          </div>
        }
      />
      <ProviderModal open={edit !== null} provider={edit === 'new' ? null : edit} onClose={() => setEdit(null)} used={edit && edit !== 'new' ? (paid.get(edit.id)?.count ?? 0) + costs.filter((c) => c.providerId === edit.id).length + db.tireChanges.filter((c) => c.providerId === edit.id).length : 0} />
    </>
  );
}

function ProviderModal({ open, onClose, provider, used }: { open: boolean; onClose: () => void; provider: ServiceProvider | null; used: number }) {
  const scope = useScope();
  const upsert = useDb((s) => s.upsert);
  const remove = useDb((s) => s.remove);
  const blank = (): ServiceProvider => ({ id: '', customerId: scope.customers[0]?.id ?? '', name: '', kinds: ['service'], city: '', address: '', phone: '', email: '', contactPerson: '', taxId: '', notes: '', active: true, createdAt: new Date().toISOString() });
  const [f, setF] = useState<ServiceProvider>(blank);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) { setF(provider ?? blank()); setTouched(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, provider?.id]);
  const set = <K extends keyof ServiceProvider>(k: K, v: ServiceProvider[K]) => setF((s) => ({ ...s, [k]: v }));
  const errors = { name: !f.name.trim() ? 'Naziv je obavezan' : null, kinds: !f.kinds.length ? 'Izaberite bar jednu vrstu usluge' : null, email: f.email && !/^\S+@\S+\.\S+$/.test(f.email) ? 'Neispravan email' : null };
  const save = () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    const p = { ...f, id: f.id || uid('sp'), name: f.name.trim() };
    if (upsert('serviceProviders', p, 'garage.manage', provider ? `Izmenjen servis „${p.name}” u šifarniku` : `Dodat servis „${p.name}” u šifarnik`)) {
      toast.success(provider ? 'Servis je sačuvan' : 'Servis je dodat u šifarnik', p.name);
      onClose();
    }
  };
  const del = async () => {
    if (!provider) return;
    if (used) return toast.error('Servis se koristi', 'Servis ima zapise (servisi, kvarovi, zamene guma). Umesto brisanja ga označite kao neaktivan.');
    if (await confirmDialog({ title: `Obrisati „${provider.name}”?`, description: 'Servis se uklanja iz šifarnika.', confirmLabel: 'Obriši', tone: 'danger' }) && remove('serviceProviders', provider.id, 'garage.manage', `Obrisan servis „${provider.name}” iz šifarnika`)) onClose();
  };
  const err = (k: keyof typeof errors) => (touched ? errors[k] : null);
  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={Store}
      size="lg"
      title={provider ? provider.name : 'Novi servis u šifarniku'}
      subtitle="Servisi iz šifarnika se biraju kod servisne istorije, kvarova, zamene guma, PP pregleda i brendiranja"
      footer={
        <>
          {provider && <Button variant="ghost" className="mr-auto text-red-600" onClick={del}>Obriši</Button>}
          <Button variant="outline" onClick={onClose}>Otkaži</Button>
          <Button variant="primary" onClick={save}>Sačuvaj</Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Naziv" required error={err('name')} className="col-span-2"><Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="npr. Vulkanizer Topola" /></Field>
        <Field label="Vrsta usluga" required error={err('kinds')} className="col-span-2">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(SERVICE_KIND_LABELS) as ServiceKind[]).map((k) => {
              const on = f.kinds.includes(k);
              return (
                <button key={k} type="button" aria-pressed={on} onClick={() => set('kinds', on ? f.kinds.filter((x) => x !== k) : [...f.kinds, k])} className={cn('rounded-full px-3 py-1 text-xs font-semibold ring-1 transition outline-brand ring-inset focus-visible:outline-2', on ? 'bg-brand-solid text-white ring-transparent' : 'bg-primary text-secondary ring-primary hover:bg-primary_hover')}>
                  {SERVICE_KIND_LABELS[k]}
                </button>
              );
            })}
          </div>
        </Field>
        {scope.customers.length > 1 && (
          <Field label="Klijent" className="col-span-2">
            <Select value={f.customerId} onChange={(e) => set('customerId', e.target.value)} disabled={!!provider}>{scope.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          </Field>
        )}
        <Field label="Adresa"><Input value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
        <Field label="Grad"><Input value={f.city} onChange={(e) => set('city', e.target.value)} /></Field>
        <Field label="Telefon"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+381 …" /></Field>
        <Field label="Email" error={err('email')}><Input value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Kontakt osoba"><Input value={f.contactPerson} onChange={(e) => set('contactPerson', e.target.value)} /></Field>
        <Field label="PIB"><Input value={f.taxId} onChange={(e) => set('taxId', e.target.value)} /></Field>
        <Field label="Napomena" className="col-span-2"><Textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
        <div className="col-span-2"><Switch checked={f.active} onChange={(v) => set('active', v)} label="Aktivan (nudi se pri unosu novih zapisa)" /></div>
      </div>
    </Modal>
  );
}

const iso = (d: Date) => format(d, 'yyyy-MM-dd');

function ProviderCostReport() {
  const scope = useScope();
  const lk = useLookups();
  const db = useDb((s) => s.db);
  const theme = useSession((s) => s.theme);
  const [from, setFrom] = useState(() => iso(subDays(new Date(), 364)));
  const [to, setTo] = useState(() => iso(new Date()));
  const [source, setSource] = useState<CostSource | ''>('');
  const [vehicle, setVehicle] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const all = useMemo(() => providerCosts(db, scope.vehicleIds, scope.customerIds), [db, scope.vehicleIds, scope.customerIds]);
  const providerById = useMemo(() => new Map(db.serviceProviders.map((p) => [p.id, p])), [db.serviceProviders]);
  const entries = all.filter((c) => c.date.slice(0, 10) >= from && c.date.slice(0, 10) <= to && (!source || c.source === source) && (!vehicle || c.vehicleId === vehicle));
  type Row = { id: string; name: string; city: string; count: number; total: number } & Record<CostSource, number>;
  const rows: Row[] = useMemo(() => {
    const m = new Map<string, Row>();
    for (const c of entries) {
      const p = providerById.get(c.providerId);
      const r = m.get(c.providerId) ?? { id: c.providerId, name: p?.name ?? '—', city: p?.city ?? '', count: 0, total: 0, service: 0, repair: 0, tires: 0, fire: 0, branding: 0 };
      r.count++;
      r.total += c.amount;
      r[c.source] += c.amount;
      m.set(c.providerId, r);
    }
    return [...m.values()].sort((a, b) => b.total - a.total);
  }, [entries, providerById]);
  const total = rows.reduce((s, r) => s + r.total, 0);
  const usedSources = (Object.keys(COST_SOURCE_LABELS) as CostSource[]).filter((s) => rows.some((r) => r[s] > 0));
  const grid = theme === 'dark' ? '#334155' : '#e2e8f0';
  const axis = { tick: { fontSize: 11, fill: '#94a3b8' }, axisLine: false, tickLine: false } as const;
  const period = `${fmtDate(from)} – ${fmtDate(to)}`;

  const exportCols: ExportColumn<Row>[] = [
    { key: 'name', label: 'Servis', value: (r) => r.name },
    { key: 'city', label: 'Grad', value: (r) => r.city },
    { key: 'count', label: 'Broj stavki', value: (r) => r.count },
    ...usedSources.map((s) => ({ key: s, label: COST_SOURCE_LABELS[s], value: (r: Row) => r[s] })),
    { key: 'total', label: 'Ukupno (RSD)', value: (r) => r.total },
    { key: 'share', label: 'Udeo %', value: (r) => (total ? Math.round((r.total / total) * 1000) / 10 : 0) },
  ];
  const cols: Column<Row>[] = [
    { key: 'name', header: 'Servis', render: (r) => <div className="max-w-44"><div className="font-semibold text-primary">{r.name}</div><div className="text-xs text-tertiary">{[r.city, `${r.count} ${r.count === 1 ? 'stavka' : 'stavki'}`].filter(Boolean).join(' · ')}</div></div>, sortValue: (r) => r.name },
    ...usedSources.map((s) => ({ key: s, header: <span title={COST_SOURCE_LABELS[s]}>{COST_SOURCE_SHORT[s]}</span>, align: 'right' as const, hideOnMobile: true, render: (r: Row) => (r[s] ? <span className="tabular-nums">{fmtMoney(r[s])}</span> : <span className="text-slate-300">—</span>), sortValue: (r: Row) => r[s] })),
    { key: 'total', header: 'Ukupno', align: 'right', render: (r) => <b className="font-semibold tabular-nums">{fmtMoney(r.total)}</b>, sortValue: (r) => r.total },
    {
      key: 'share',
      header: 'Udeo',
      render: (r) => (
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-10 rounded-full bg-secondary"><div className="h-full rounded-full bg-brand-solid" style={{ width: `${total ? (r.total / total) * 100 : 0}%` }} /></div>
          <span className="w-9 text-right text-xs tabular-nums text-tertiary">{total ? fmtNum((r.total / total) * 100, 1) : 0}%</span>
        </div>
      ),
      sortValue: (r) => r.total,
      hideOnMobile: true,
    },
  ];
  const open = rows.find((r) => r.id === openId);
  const openEntries = entries.filter((c) => c.providerId === openId).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Period"><DateRangePicker from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} /></Field>
          <Field label="Vrsta troška">
            <Select value={source} onChange={(e) => setSource(e.target.value as CostSource | '')} className="w-52!">
              <option value="">Sve vrste</option>
              {(Object.keys(COST_SOURCE_LABELS) as CostSource[]).map((s) => <option key={s} value={s}>{COST_SOURCE_LABELS[s]}</option>)}
            </Select>
          </Field>
          <Field label="Vozilo">
            <Select value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="w-48!">
              <option value="">Sva vozila</option>
              {scope.vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration}</option>)}
            </Select>
          </Field>
          <span className="flex-1" />
          <ExportMenu label="Izvezi izveštaj" onExport={async (fmt) => { await exportRows(rows, exportCols, fmt, { title: 'Troškovi po servisu', subtitle: `Period: ${period} · ukupno ${fmtMoney(total)}`, filename: 'troskovi-po-servisu' }); }} />
        </div>
      </Card>
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="min-w-0">
          <CardHeader title="Plaćeno po servisu" subtitle={`${period} · ${entries.length} stavki · ukupno ${fmtMoney(total)}`} icon={Receipt} />
          <DataTable rows={rows} columns={cols} rowKey={(r) => r.id} onRowClick={(r) => setOpenId(r.id)} dense pageSize={12} empty={<div className="py-8 text-center text-sm text-tertiary">Nema troškova u izabranom periodu.</div>} />
        </Card>
        <Card>
          <CardHeader title="Najveći iznosi" subtitle="Top 8 servisa u periodu" />
          <div style={{ height: Math.max(160, Math.min(8, rows.length) * 38) }}>
            <ResponsiveContainer>
              <BarChart data={rows.slice(0, 8)} layout="vertical" margin={{ left: 4, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} horizontal={false} />
                <XAxis type="number" {...axis} tickFormatter={(v: number) => (v >= 1e6 ? `${fmtNum(v / 1e6, 1)} M` : `${fmtNum(v / 1000, 0)} k`)} />
                <YAxis type="category" dataKey="name" {...axis} width={130} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} formatter={(v: number) => [fmtMoney(v), 'Plaćeno']} />
                <Bar dataKey="total" fill="#0d9488" radius={[0, 4, 4, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
      <Drawer
        open={!!open}
        onClose={() => setOpenId(null)}
        width="lg"
        title={open?.name ?? ''}
        subtitle={open ? `${period} · ${open.count} stavki · ${fmtMoney(open.total)}` : undefined}
        headerExtra={open && (
          <ExportMenu onExport={async (fmt) => {
            await exportRows(openEntries, [
              { key: 'date', label: 'Datum', value: (c) => fmtDate(c.date) },
              { key: 'veh', label: 'Vozilo', value: (c) => lk.reg(c.vehicleId) },
              { key: 'src', label: 'Vrsta', value: (c) => COST_SOURCE_LABELS[c.source] },
              { key: 'desc', label: 'Opis', value: (c) => c.description },
              { key: 'amount', label: 'Iznos (RSD)', value: (c) => c.amount },
            ], fmt, { title: `Troškovi – ${open.name}`, subtitle: `Period: ${period} · ukupno ${fmtMoney(open.total)}`, filename: `troskovi-${open.name}` });
          }} />
        )}
      >
        <div className="p-5">
          <DataTable
            rows={openEntries}
            rowKey={(c) => `${c.source}-${c.date}-${c.vehicleId}-${c.amount}`}
            dense
            pageSize={20}
            columns={[
              { key: 'date', header: 'Datum', render: (c) => fmtDate(c.date), sortValue: (c) => c.date },
              { key: 'veh', header: 'Vozilo', render: (c) => <b className="font-semibold">{lk.reg(c.vehicleId)}</b>, sortValue: (c) => lk.reg(c.vehicleId) },
              { key: 'src', header: 'Vrsta', render: (c) => <Badge tone={c.source === 'tires' ? 'blue' : c.source === 'repair' ? 'amber' : 'slate'}>{COST_SOURCE_LABELS[c.source]}</Badge>, sortValue: (c) => c.source },
              { key: 'desc', header: 'Opis', render: (c) => <span className="block max-w-56 whitespace-normal text-sm">{c.description}</span> },
              { key: 'amount', header: 'Iznos', align: 'right', render: (c) => <span className="whitespace-nowrap tabular-nums">{fmtMoney(c.amount)}</span>, sortValue: (c) => c.amount },
            ]}
          />
        </div>
      </Drawer>
    </div>
  );
}
