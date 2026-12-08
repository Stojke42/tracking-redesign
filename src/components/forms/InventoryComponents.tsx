import { useEffect, useMemo, useState } from 'react';
import { Link2, Pencil, Plus, Trash2, Unlink } from 'lucide-react';
import { Badge, Button, DataTable, Drawer, Field, Input, KeyValue, Modal, Select, type Column } from '@/components/ui';
import { useDb } from '@/store/db';
import { useLookups, useScope } from '@/hooks/useScope';
import { confirmDialog, toast } from '@/store/toast';
import { INVENTORY_STATUS_LABELS } from '@/lib/labels';
import { fmtDate, fmtDateTime, fmtNum, uid } from '@/lib/format';
import { CATEGORY_BY_ID, type CategoryConfig, type FieldDef } from '@/pages/garage/garageConfig';
import type { InventoryCategory, InventoryItem } from '@/types';
import { SET_STATUS_LABELS } from '@/lib/tires';
import { TIRE_POSITIONS } from '@/pages/garage/garageConfig';
import { PhotoGallery, PhotoPicker } from '@/components/media/Photos';

export function StatusBadge({ status }: { status: string }) {
  const m = INVENTORY_STATUS_LABELS[status] ?? { label: status, tone: 'slate' as const };
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

export function ValidityCell({ date }: { date: string | null }) {
  if (!date) return <span className="text-slate-300">—</span>;
  const days = Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
  return (
    <span className={days < 0 ? 'font-semibold text-red-600' : days <= 30 ? 'font-semibold text-amber-600' : ''}>
      {fmtDate(date)}
      {days < 0 ? <span className="ml-1 text-xs">(isteklo)</span> : days <= 30 ? <span className="ml-1 text-xs">(za {days} d)</span> : null}
    </span>
  );
}

const fmtAttr = (f: FieldDef, v: unknown, providerName?: (id: string) => string) => {
  if (v === null || v === undefined || v === '') return '—';
  if (f.type === 'provider') return providerName?.(String(v)) ?? String(v);
  if (f.type === 'date') return fmtDate(String(v));
  if (f.type === 'number') return `${fmtNum(Number(v), f.suffix === 'mm' ? 1 : 0)}${f.suffix ? ` ${f.suffix}` : ''}`;
  return String(v);
};

/** Service provider id → name, from the registry. */
export function useProviderName() {
  const providers = useDb((s) => s.db.serviceProviders);
  return useMemo(() => {
    const m = new Map(providers.map((p) => [p.id, p.name]));
    return (id: string) => (id ? m.get(id) ?? '—' : '—');
  }, [providers]);
}

export function InventoryFormModal({ open, onClose, category, item, defaultVehicleId, defaultSetId }: { open: boolean; onClose: () => void; category: InventoryCategory; item?: InventoryItem | null; defaultVehicleId?: string; defaultSetId?: string }) {
  const cfg = CATEGORY_BY_ID[category];
  const scope = useScope();
  const upsert = useDb((s) => s.upsert);
  const inventory = useDb((s) => s.db.inventory);
  const providers = useDb((s) => s.db.serviceProviders);
  const isTire = category === 'tires';
  const isSet = category === 'tire_sets';
  const sets = useMemo(() => (isTire ? inventory.filter((i) => i.category === 'tire_sets' && scope.inventory.some((x) => x.id === i.id)) : []), [isTire, inventory, scope.inventory]);
  const [newTires, setNewTires] = useState(4);
  const blank = (): InventoryItem => ({
    id: '', category, customerId: scope.vehicles.find((v) => v.id === defaultVehicleId)?.customerId ?? scope.customers[0]?.id ?? '', name: '', identifier: '', vehicleId: defaultVehicleId ?? null, employeeId: null,
    ...(isTire ? { setId: defaultSetId ?? null } : {}),
    status: isTire ? 'stock' : isSet ? 'stored' : cfg.statuses[0], validUntil: cfg.hasValidity ? new Date(Date.now() + 365 * 86400000).toISOString() : null, attributes: {}, history: [], createdAt: new Date().toISOString(),
  });
  const [f, setF] = useState<InventoryItem>(item ?? blank());
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setF(item ?? blank());
      setTouched(false);
      setNewTires(4);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id, category]);
  const setAttr = (k: string, v: string | number | null) => setF((s) => ({ ...s, attributes: { ...s.attributes, [k]: v } }));
  const missing = !f.name.trim() || !f.identifier.trim() || cfg.fields.some((fd) => fd.required && !f.attributes[fd.key]);
  const save = () => {
    setTouched(true);
    if (missing) return;
    const now = new Date().toISOString();
    const userName = scope.user?.name ?? '';
    const tireSet = isTire && f.setId ? inventory.find((i) => i.id === f.setId) : null;
    const veh = tireSet ? scope.vehicles.find((v) => v.id === tireSet.vehicleId) : f.vehicleId ? scope.vehicles.find((v) => v.id === f.vehicleId) : null;
    const next: InventoryItem = {
      ...f,
      id: f.id || uid('i'),
      customerId: veh?.customerId ?? f.customerId,
      history: item
        ? item.vehicleId !== f.vehicleId
          ? [...f.history, { date: now, action: f.vehicleId ? 'assigned' : 'unassigned', vehicleId: f.vehicleId, note: f.vehicleId ? 'Dodeljeno vozilu' : 'Uklonjeno sa vozila', user: userName }]
          : [...f.history, { date: now, action: 'updated', vehicleId: f.vehicleId, note: 'Izmenjeni podaci', user: userName }]
        : [{ date: now, action: 'created', vehicleId: f.vehicleId, note: 'Kreiran zapis', user: userName }, ...(f.vehicleId ? [{ date: now, action: 'assigned' as const, vehicleId: f.vehicleId, note: 'Dodeljeno vozilu', user: userName }] : [])],
    };
    if (upsert('inventory', next, 'garage.manage', `${item ? 'Izmenjen' : 'Kreiran'} zapis „${next.name}” (${cfg.label})`)) {
      if (isSet && !item && newTires > 0) {
        const positions = newTires === 2 ? ['PL', 'PD'] : newTires === 6 ? ['PL', 'PD', 'ZL spolja', 'ZL unutra', 'ZD unutra', 'ZD spolja'] : ['PL', 'PD', 'ZL', 'ZD', 'Rezerva'];
        const season = ({ Zimski: 'Zimska', Letnji: 'Letnja', Celogodišnji: 'Celogodišnja' } as Record<string, string>)[String(next.attributes.season)] ?? null;
        for (let n = 0; n < newTires; n++) {
          upsert('inventory', {
            id: uid('ty'), category: 'tires', customerId: next.customerId, name: `${next.attributes.brand || 'Guma'} ${next.attributes.dimension || ''}`.trim(), identifier: `DOT ${String(n + 1).padStart(2, '0')}${String(new Date().getFullYear()).slice(2)}`,
            vehicleId: null, employeeId: null, status: 'stock', validUntil: null, setId: next.id,
            attributes: { brand: next.attributes.brand ?? '', dimension: next.attributes.dimension ?? '', position: positions[n] ?? 'Rezerva', season, treadDepth: season === 'Zimska' ? 8 : 7.5, km: 0 },
            history: [{ date: now, action: 'created', vehicleId: null, note: `Kreirana uz komplet „${next.name}”`, user: userName }], createdAt: now,
          }, null);
        }
      }
      toast.success(item ? 'Izmene su sačuvane' : `${cfg.singular} je dodat(a)`, isSet && !item && newTires > 0 ? `${next.name} · ${newTires} gum${newTires === 1 ? 'a' : 'e'}` : next.name);
      onClose();
    }
  };
  return (
    <Modal open={open} onClose={onClose} icon={cfg.icon} title={item ? `Izmena: ${item.name}` : `Novi zapis – ${cfg.singular}`} size="lg" footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" onClick={save}>Sačuvaj</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Naziv" required error={touched && !f.name.trim() ? 'Obavezno polje' : null} className="col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Identifikator / broj" required error={touched && !f.identifier.trim() ? 'Obavezno polje' : null}><Input value={f.identifier} onChange={(e) => setF({ ...f, identifier: e.target.value })} /></Field>
        {isTire ? (
          <>
            <Field label="Komplet" hint={f.setId ? 'Guma prati komplet: vozilo i montaža se preuzimaju sa kompleta.' : 'Guma bez kompleta je na lageru.'}>
              <Select value={f.setId ?? ''} onChange={(e) => setF({ ...f, setId: e.target.value || null })}>
                <option value="">— bez kompleta (lager) —</option>
                {sets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            {!f.setId && (
              <Field label="Status">
                <Select value={f.status === 'disposed' ? 'disposed' : 'stock'} onChange={(e) => setF({ ...f, status: e.target.value })}>
                  <option value="stock">{INVENTORY_STATUS_LABELS.stock.label}</option>
                  <option value="disposed">{INVENTORY_STATUS_LABELS.disposed.label}</option>
                </Select>
              </Field>
            )}
          </>
        ) : (
          <Field label="Status" hint={isSet && f.status === 'mounted' ? 'Komplet koji je do sada bio na vozilu biće demontiran.' : undefined}>
            <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{cfg.statuses.map((s) => <option key={s} value={s} disabled={isSet && s === 'mounted' && !f.vehicleId}>{(isSet ? SET_STATUS_LABELS[s]?.label : INVENTORY_STATUS_LABELS[s]?.label) ?? s}</option>)}</Select>
          </Field>
        )}
        {isTire ? null : cfg.assignTo === 'vehicle' ? (
          <Field label="Dodeljeno vozilu">
            <Select value={f.vehicleId ?? ''} onChange={(e) => setF({ ...f, vehicleId: e.target.value || null, ...(isSet && !e.target.value ? { status: 'stored' } : {}) })}>
              <option value="">— nije dodeljeno —</option>
              {scope.vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration} – {v.name}</option>)}
            </Select>
          </Field>
        ) : (
          <Field label="Dodeljeno zaposlenom">
            <Select value={f.employeeId ?? ''} onChange={(e) => setF({ ...f, employeeId: e.target.value || null })}>
              <option value="">— nije dodeljeno —</option>
              {scope.employees.map((e) => <option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>)}
            </Select>
          </Field>
        )}
        {cfg.hasValidity && (
          <Field label={cfg.validityLabel ?? 'Važi do'}><Input type="date" value={f.validUntil?.slice(0, 10) ?? ''} onChange={(e) => setF({ ...f, validUntil: e.target.value ? new Date(e.target.value).toISOString() : null })} /></Field>
        )}
        {cfg.fields.map((fd) => (
          <Field key={fd.key} label={`${fd.label}${fd.suffix ? ` (${fd.suffix})` : ''}`} required={fd.required} error={touched && fd.required && !f.attributes[fd.key] ? 'Obavezno polje' : null}>
            {fd.type === 'provider' ? (
              <Select value={String(f.attributes[fd.key] ?? '')} onChange={(e) => setAttr(fd.key, e.target.value || null)}>
                <option value="">— izaberite iz šifarnika servisa —</option>
                {providers
                  .filter((p) => p.customerId === (scope.vehicles.find((v) => v.id === f.vehicleId)?.customerId ?? f.customerId) && (p.active || p.id === f.attributes[fd.key]) && (!fd.kinds || p.kinds.some((k) => fd.kinds!.includes(k))))
                  .map((p) => <option key={p.id} value={p.id}>{p.name}{p.city ? ` – ${p.city}` : ''}</option>)}
              </Select>
            ) : fd.type === 'select' ? (
              <Select value={String(f.attributes[fd.key] ?? '')} onChange={(e) => setAttr(fd.key, e.target.value)}>
                <option value="">—</option>
                {(fd.key === 'position' && isTire ? TIRE_POSITIONS : fd.options!).map((o) => <option key={o}>{o}</option>)}
              </Select>
            ) : fd.type === 'date' ? (
              <Input type="date" value={String(f.attributes[fd.key] ?? '').slice(0, 10)} onChange={(e) => setAttr(fd.key, e.target.value ? new Date(e.target.value).toISOString() : null)} />
            ) : (
              <Input type={fd.type} value={String(f.attributes[fd.key] ?? '')} onChange={(e) => setAttr(fd.key, fd.type === 'number' ? Number(e.target.value) : e.target.value)} />
            )}
          </Field>
        ))}
        {cfg.photos && (
          <Field label={category === 'defects' && /nezgoda|Oštećenje/.test(String(f.attributes.cause ?? '')) ? 'Fotografije oštećenja na vozilu' : cfg.photos.label} className="col-span-2">
            <PhotoPicker value={f.photos ?? []} onChange={(photos) => setF((s) => ({ ...s, photos }))} max={cfg.photos.max} hint={cfg.photos.hint} />
          </Field>
        )}
        {isSet && !item && (
          <Field label="Broj novih guma u kompletu" hint="Gume se kreiraju sa podacima kompleta; kasnije ih možete izmeniti ili dodati postojeće sa lagera." className="col-span-2">
            <Select value={String(newTires)} onChange={(e) => setNewTires(Number(e.target.value))}>
              {[0, 1, 2, 4, 5, 6, 8].map((n) => <option key={n} value={n}>{n === 0 ? 'Bez novih guma (dodaću postojeće)' : `${n} gum${n === 1 ? 'a' : 'e'}`}</option>)}
            </Select>
          </Field>
        )}
      </div>
    </Modal>
  );
}

export function InventoryDetailDrawer({ item, onClose, onEdit }: { item: InventoryItem | null; onClose: () => void; onEdit: (i: InventoryItem) => void }) {
  const scope = useScope();
  const providerName = useProviderName();
  const lk = useLookups();
  const upsert = useDb((s) => s.upsert);
  const remove = useDb((s) => s.remove);
  const [assignTo, setAssignTo] = useState('');
  useEffect(() => setAssignTo(''), [item?.id]);
  if (!item) return null;
  const cfg = CATEGORY_BY_ID[item.category];
  const canManage = scope.can('garage.manage');
  const assign = (vehicleId: string | null) => {
    const now = new Date().toISOString();
    const next = { ...item, vehicleId, history: [...item.history, { date: now, action: vehicleId ? ('assigned' as const) : ('unassigned' as const), vehicleId, note: vehicleId ? `Dodeljeno vozilu ${lk.reg(vehicleId)}` : `Uklonjeno sa vozila ${lk.reg(item.vehicleId)}`, user: scope.user?.name ?? '' }] };
    if (upsert('inventory', next, 'garage.manage', vehicleId ? `„${item.name}” dodeljeno vozilu ${lk.reg(vehicleId)}` : `„${item.name}” uklonjeno sa vozila`)) toast.success(vehicleId ? 'Dodeljeno vozilu' : 'Uklonjeno sa vozila', lk.reg(vehicleId ?? item.vehicleId));
  };
  return (
    <Drawer
      open
      onClose={onClose}
      title={item.name}
      subtitle={`${cfg.singular} · ${item.identifier}`}
      width="md"
      footer={
        canManage && (
          <>
            <Button variant="ghost" icon={Trash2} className="mr-auto text-red-600" onClick={async () => {
              if (await confirmDialog({ title: `Obrisati „${item.name}”?`, description: 'Zapis i istorija dodela biće trajno uklonjeni.', confirmLabel: 'Obriši' })) {
                if (remove('inventory', item.id, 'garage.manage', `Obrisan zapis „${item.name}”`)) { toast.success('Zapis obrisan'); onClose(); }
              }
            }}>Obriši</Button>
            <Button variant="primary" icon={Pencil} onClick={() => onEdit(item)}>Izmeni</Button>
          </>
        )
      }
    >
      <div className="space-y-6 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl text-white" style={{ background: cfg.color }}><cfg.icon size={20} /></div>
          <div className="flex-1"><StatusBadge status={item.status} /></div>
          {cfg.hasValidity && <div className="text-right text-xs"><div className="text-slate-400">{cfg.validityLabel}</div><ValidityCell date={item.validUntil} /></div>}
        </div>
        {cfg.photos && !!item.photos?.length && (
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{cfg.photos.label} ({item.photos.length})</div>
            <PhotoGallery photos={item.photos} />
          </div>
        )}
        <KeyValue
          items={[
            { label: 'Identifikator', value: <span className="font-mono">{item.identifier}</span> },
            { label: cfg.assignTo === 'vehicle' ? 'Vozilo' : 'Zaposleni', value: cfg.assignTo === 'vehicle' ? (item.vehicleId ? lk.reg(item.vehicleId) : 'Nije dodeljeno') : lk.empName(item.employeeId) },
            { label: 'Klijent', value: lk.customers.get(item.customerId)?.name },
            { label: 'Kreirano', value: fmtDate(item.createdAt) },
            ...cfg.fields.map((fd) => ({ label: fd.label, value: fmtAttr(fd, item.attributes[fd.key], providerName) })),
          ]}
        />
        {cfg.assignTo === 'vehicle' && canManage && (
          <div className="rounded-xl border border-slate-200/80 p-3.5 dark:border-slate-800">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Dodela vozilu</div>
            <div className="flex gap-2">
              <Select inputSize="sm" value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
                <option value="">— izaberite vozilo —</option>
                {scope.vehicles.filter((v) => v.id !== item.vehicleId).map((v) => <option key={v.id} value={v.id}>{v.registration} – {v.name}</option>)}
              </Select>
              <Button size="sm" variant="primary" icon={Link2} disabled={!assignTo} onClick={() => { assign(assignTo); setAssignTo(''); }}>Dodeli</Button>
              {item.vehicleId && <Button size="sm" variant="outline" icon={Unlink} onClick={() => assign(null)}>Ukloni</Button>}
            </div>
          </div>
        )}
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Istorija dodela</div>
          <ol className="relative space-y-3 border-l-2 border-slate-100 pl-4 dark:border-slate-800">
            {[...item.history].reverse().map((h, i) => (
              <li key={i} className="relative">
                <span className={`absolute left-[-21px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-slate-900 ${h.action === 'assigned' ? 'bg-emerald-500' : h.action === 'unassigned' ? 'bg-red-500' : 'bg-slate-400'}`} />
                <div className="text-sm font-medium text-primary">{h.note}{h.vehicleId && h.action === 'assigned' && !h.note.includes(lk.reg(h.vehicleId)) ? ` – ${lk.reg(h.vehicleId)}` : ''}</div>
                <div className="text-xs text-slate-400">{fmtDateTime(h.date)} · {h.user}</div>
              </li>
            ))}
            {item.history.length === 0 && <li className="text-xs text-slate-400">Nema zabeleženih promena.</li>}
          </ol>
        </div>
      </div>
    </Drawer>
  );
}

export function InventoryList({ category, vehicleId, compact }: { category: InventoryCategory; vehicleId?: string; compact?: boolean }) {
  const cfg: CategoryConfig = CATEGORY_BY_ID[category];
  const scope = useScope();
  const lk = useLookups();
  const all = useDb((s) => s.db.inventory);
  const providerName = useProviderName();
  const [status, setStatus] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [edit, setEdit] = useState<InventoryItem | null | 'new'>(null);
  const scopedIds = useMemo(() => new Set(scope.inventory.map((i) => i.id)), [scope.inventory]);
  const rows = all.filter((i) => i.category === category && scopedIds.has(i.id) && (!vehicleId || i.vehicleId === vehicleId) && (!status || i.status === status) && (!vehicleFilter || i.vehicleId === vehicleFilter));
  const open = rows.find((r) => r.id === openId) ?? all.find((r) => r.id === openId) ?? null;
  const cols: Column<InventoryItem>[] = [
    {
      key: 'name',
      header: 'Naziv',
      render: (i) => (
        <span className="inline-flex items-center gap-2">
          {cfg.photos && (i.photos?.length ? <img src={i.photos[0]} alt="" className="h-8 w-11 shrink-0 rounded-md object-cover ring-1 ring-secondary" /> : null)}
          <span className="font-semibold text-primary">{i.name}</span>
          {cfg.photos && (i.photos?.length ?? 0) > 1 && <span className="text-xs text-tertiary">+{i.photos!.length - 1}</span>}
        </span>
      ),
      sortValue: (i) => i.name,
    },
    { key: 'id', header: 'Identifikator', render: (i) => <span className="font-mono text-xs">{i.identifier}</span>, sortValue: (i) => i.identifier, hideOnMobile: true },
    ...(!vehicleId ? [{ key: 'veh', header: cfg.assignTo === 'vehicle' ? 'Vozilo' : 'Zaposleni', render: (i: InventoryItem) => (cfg.assignTo === 'vehicle' ? (i.vehicleId ? <b className="font-semibold">{lk.reg(i.vehicleId)}</b> : <span className="text-slate-400">—</span>) : lk.empName(i.employeeId)), sortValue: (i: InventoryItem) => (cfg.assignTo === 'vehicle' ? lk.reg(i.vehicleId) : lk.empName(i.employeeId)) }] : []),
    ...cfg.columns.slice(0, compact ? 1 : 3).map((k) => {
      const fd = cfg.fields.find((x) => x.key === k)!;
      return { key: k, header: fd.label, render: (i: InventoryItem) => fmtAttr(fd, i.attributes[k], providerName), sortValue: (i: InventoryItem) => (fd.type === 'provider' ? providerName(String(i.attributes[k] ?? '')) : (i.attributes[k] as string | number) ?? null), hideOnMobile: true };
    }),
    ...(cfg.hasValidity ? [{ key: 'valid', header: cfg.validityLabel ?? 'Važi do', render: (i: InventoryItem) => <ValidityCell date={i.validUntil} />, sortValue: (i: InventoryItem) => i.validUntil }] : []),
    { key: 'status', header: 'Status', render: (i) => <StatusBadge status={i.status} />, sortValue: (i) => i.status },
  ];
  return (
    <>
      <DataTable
        rows={rows}
        columns={cols}
        rowKey={(i) => i.id}
        onRowClick={(i) => setOpenId(i.id)}
        searchText={(i) => `${i.name} ${i.identifier} ${lk.reg(i.vehicleId)} ${Object.entries(i.attributes).map(([k, v]) => (k === 'providerId' ? providerName(String(v ?? '')) : v)).join(' ')}`}
        pageSize={compact ? 8 : 15}
        dense
        toolbar={
          <>
            <Select inputSize="sm" value={status} onChange={(e) => setStatus(e.target.value)} className="w-40!">
              <option value="">Svi statusi</option>
              {cfg.statuses.map((s) => <option key={s} value={s}>{INVENTORY_STATUS_LABELS[s]?.label ?? s}</option>)}
            </Select>
            {!vehicleId && cfg.assignTo === 'vehicle' && (
              <Select inputSize="sm" value={vehicleFilter} onChange={(e) => setVehicleFilter(e.target.value)} className="w-40!">
                <option value="">Sva vozila</option>
                {scope.vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration}</option>)}
              </Select>
            )}
            {scope.can('garage.manage') && <Button size="sm" variant="primary" icon={Plus} className="ml-auto" onClick={() => setEdit('new')}>Dodaj</Button>}
          </>
        }
      />
      <InventoryDetailDrawer item={open} onClose={() => setOpenId(null)} onEdit={(i) => setEdit(i)} />
      <InventoryFormModal open={edit !== null} onClose={() => setEdit(null)} category={category} item={edit === 'new' ? null : edit} defaultVehicleId={vehicleId} />
    </>
  );
}
