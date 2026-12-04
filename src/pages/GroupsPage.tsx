import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRightLeft, Car, FolderTree, GripVertical, LayoutGrid, Pencil, Plus, Table2, Trash2, Users } from 'lucide-react';
import { Badge, Button, Card, DataTable, Field, Input, Modal, MultiSelect, PageHeader, Segmented, Select, Textarea, cn, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { useLive } from '@/store/live';
import { toast } from '@/store/toast';
import { VEHICLE_TYPE_ICONS } from '@/lib/labels';
import { uid } from '@/lib/format';
import { VehicleStatusBadge } from '@/components/tracking/VehicleTree';
import type { Group } from '@/types';

const COLORS = ['#2b7fff', '#8b5cf6', '#f59e0b', '#10b981', '#ef4444', '#06b6d4', '#ec4899', '#84cc16', '#0f2147', '#64748b'];

export function GroupsPage() {
  const scope = useScope();
  const lk = useLookups();
  const db = useDb((s) => s.db);
  const moveVehicle = useDb((s) => s.moveVehicle);
  const positions = useLive((s) => s.positions);
  const nav = useNavigate();
  const [view, setView] = useState<'tree' | 'table'>('tree');
  const [edit, setEdit] = useState<Group | null | 'new'>(null);
  const [del, setDel] = useState<Group | null>(null);
  const [move, setMove] = useState<{ vehicleId: string } | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const canManage = scope.can('groups.manage');

  const stats = (g: Group) => {
    const vs = db.vehicles.filter((v) => v.groupId === g.id);
    const emps = db.employees.filter((e) => e.groupIds.includes(g.id));
    const active = vs.filter((v) => v.gpsDeviceId && v.status === 'active').length;
    const moving = vs.filter((v) => positions[v.id]?.state === 'moving').length;
    return { vs, emps, active, inactive: vs.length - active, moving };
  };

  const onDrop = (groupId: string, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const vid = e.dataTransfer.getData('text/vehicle');
    const v = db.vehicles.find((x) => x.id === vid);
    if (!v || v.groupId === groupId) return;
    if (moveVehicle(vid, groupId)) toast.success('Vozilo premešteno', `${v.registration} → ${lk.groups.get(groupId)?.name}`);
  };

  const byCustomer = useMemo(() => {
    const m = new Map<string, Group[]>();
    for (const g of scope.groups) m.set(g.customerId, [...(m.get(g.customerId) ?? []), g]);
    return Array.from(m.entries());
  }, [scope.groups]);

  const tableCols: Column<Group>[] = [
    { key: 'name', header: 'Grupa', render: (g) => <span className="flex items-center gap-2 font-semibold"><span className="h-3 w-3 rounded" style={{ background: g.color }} />{g.name}</span>, sortValue: (g) => g.name },
    { key: 'customer', header: 'Klijent', render: (g) => lk.customers.get(g.customerId)?.name, sortValue: (g) => lk.customers.get(g.customerId)?.name },
    { key: 'vehicles', header: 'Vozila', render: (g) => stats(g).vs.length, sortValue: (g) => stats(g).vs.length, align: 'right' },
    { key: 'emps', header: 'Zaposleni', render: (g) => stats(g).emps.length, sortValue: (g) => stats(g).emps.length, align: 'right' },
    { key: 'active', header: 'Aktivna', render: (g) => <Badge tone="green">{stats(g).active}</Badge>, align: 'right' },
    { key: 'inactive', header: 'Neaktivna / bez GPS', render: (g) => <Badge tone={stats(g).inactive ? 'amber' : 'slate'}>{stats(g).inactive}</Badge>, align: 'right' },
    { key: 'desc', header: 'Opis', render: (g) => <span className="block max-w-xs truncate text-slate-500">{g.description}</span>, hideOnMobile: true },
    ...(canManage ? [{ key: 'act', header: '', align: 'right' as const, render: (g: Group) => <div className="flex justify-end gap-1"><Button size="icon-sm" variant="ghost" icon={Pencil} onClick={(e) => { e.stopPropagation(); setEdit(g); }} /><Button size="icon-sm" variant="ghost" icon={Trash2} onClick={(e) => { e.stopPropagation(); setDel(g); }} /></div> }] : []),
  ];

  return (
    <PageContainer>
      <PageHeader
        icon={FolderTree}
        title="Grupe vozila"
        subtitle={`${scope.groups.length} grupa · ${scope.vehicles.length} vozila${canManage ? ' · prevucite vozilo u drugu grupu' : ''}`}
        actions={
          <>
            <Segmented value={view} onChange={setView} options={[{ id: 'tree', label: 'Stablo', icon: LayoutGrid }, { id: 'table', label: 'Tabela', icon: Table2 }]} />
            {canManage && <Button variant="outline" icon={ArrowRightLeft} onClick={() => setMove({ vehicleId: '' })}>Premesti vozilo</Button>}
            {canManage && <Button variant="primary" icon={Plus} onClick={() => setEdit('new')}>Nova grupa</Button>}
          </>
        }
      />
      {view === 'table' ? (
        <DataTable rows={scope.groups} columns={tableCols} rowKey={(g) => g.id} searchText={(g) => g.name} onRowClick={(g) => canManage && setEdit(g)} />
      ) : (
        byCustomer.map(([cid, groups]) => (
          <div key={cid} className="mb-8">
            {scope.customers.length > 1 && <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">{lk.customers.get(cid)?.name}</h2>}
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {groups.map((g) => {
                const s = stats(g);
                return (
                  <Card
                    key={g.id}
                    padded={false}
                    className={cn('flex flex-col overflow-hidden transition', dragOver === g.id && 'ring-2 ring-brand-500')}
                    onDragOver={(e) => { if (canManage) { e.preventDefault(); setDragOver(g.id); } }}
                    onDragLeave={() => setDragOver(null)}
                    onDrop={(e) => canManage && onDrop(g.id, e)}
                  >
                    <div className="h-1.5" style={{ background: g.color }} />
                    <div className="flex items-start gap-3 p-4 pb-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: g.color }}><FolderTree size={18} /></div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 dark:text-white">{g.name}</div>
                        <div className="truncate text-xs text-slate-500">{lk.customers.get(g.customerId)?.name} · {g.description}</div>
                      </div>
                      {canManage && (
                        <div className="flex gap-0.5">
                          <Button size="icon-sm" variant="ghost" icon={Pencil} onClick={() => setEdit(g)} title="Izmeni grupu" />
                          <Button size="icon-sm" variant="ghost" icon={Trash2} onClick={() => setDel(g)} title="Obriši grupu" />
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-px border-y border-slate-100 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
                      {[['Vozila', s.vs.length], ['Zaposleni', s.emps.length], ['Aktivna', s.active], ['Neaktivna', s.inactive]].map(([l, n]) => (
                        <div key={l as string} className="bg-white px-3 py-2 text-center dark:bg-slate-900">
                          <div className="text-base font-semibold text-slate-900 dark:text-white">{n as number}</div>
                          <div className="text-[10px] uppercase tracking-wide text-slate-400">{l as string}</div>
                        </div>
                      ))}
                    </div>
                    <ul className="max-h-72 flex-1 space-y-0.5 overflow-y-auto p-2">
                      {s.vs.length === 0 && <li className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-700">Prevucite vozila ovde</li>}
                      {s.vs.map((v) => {
                        const I = VEHICLE_TYPE_ICONS[v.type];
                        return (
                          <li
                            key={v.id}
                            draggable={canManage}
                            onDragStart={(e) => e.dataTransfer.setData('text/vehicle', v.id)}
                            className={cn('group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60', canManage && 'cursor-grab active:cursor-grabbing')}
                          >
                            {canManage && <GripVertical size={14} className="text-slate-300" />}
                            <I size={15} className="text-slate-400" />
                            <button onClick={() => nav(`/garage/vehicles/${v.id}`)} className="text-[13px] font-semibold text-slate-800 hover:text-brand-600 dark:text-slate-100">{v.registration}</button>
                            <span className="truncate text-[11px] text-slate-400">{v.name}</span>
                            <span className="ml-auto"><VehicleStatusBadge live={positions[v.id]} compact /></span>
                            {canManage && <Button size="xs" variant="ghost" icon={ArrowRightLeft} className="opacity-0 group-hover:opacity-100" onClick={() => setMove({ vehicleId: v.id })} title="Premesti" />}
                          </li>
                        );
                      })}
                    </ul>
                    {s.emps.length > 0 && (
                      <div className="flex items-center gap-1.5 border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-500 dark:border-slate-800">
                        <Users size={13} />
                        <span className="truncate">{s.emps.map((e) => `${e.firstName} ${e.lastName}`).join(', ')}</span>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        ))
      )}
      <GroupFormModal open={edit !== null} group={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />
      <DeleteGroupModal group={del} onClose={() => setDel(null)} />
      <MoveVehicleModal state={move} onClose={() => setMove(null)} />
    </PageContainer>
  );
}

function GroupFormModal({ open, group, onClose }: { open: boolean; group: Group | null; onClose: () => void }) {
  const scope = useScope();
  const db = useDb((s) => s.db);
  const upsert = useDb((s) => s.upsert);
  const [f, setF] = useState<Group>({ id: '', customerId: '', name: '', color: COLORS[0], description: '' });
  const [emps, setEmps] = useState<string[]>([]);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!open) return;
    setF(group ?? { id: '', customerId: scope.customers[0]?.id ?? '', name: '', color: COLORS[scope.groups.length % COLORS.length], description: '' });
    setEmps(group ? db.employees.filter((e) => e.groupIds.includes(group.id)).map((e) => e.id) : []);
    setTouched(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group?.id]);
  const dup = db.groups.some((g) => g.customerId === f.customerId && g.name.trim().toLowerCase() === f.name.trim().toLowerCase() && g.id !== f.id);
  const err = !f.name.trim() ? 'Unesite naziv grupe' : dup ? 'Grupa sa ovim nazivom već postoji' : null;
  const save = () => {
    setTouched(true);
    if (err) return;
    const g: Group = { ...f, id: f.id || uid('g'), name: f.name.trim() };
    if (!upsert('groups', g, 'groups.manage', `${group ? 'Izmenjena' : 'Kreirana'} grupa „${g.name}”`)) return;
    // employee assignments
    for (const e of db.employees.filter((x) => x.customerId === g.customerId && scope.employeeIds.has(x.id))) {
      const has = e.groupIds.includes(g.id);
      const want = emps.includes(e.id);
      if (has !== want) upsert('employees', { ...e, groupIds: want ? [...e.groupIds, g.id] : e.groupIds.filter((x) => x !== g.id) }, null);
    }
    if (!group && scope.user?.role === 'fleet_admin' && scope.employee && !emps.includes(scope.employee.id)) {
      upsert('employees', { ...scope.employee, groupIds: [...scope.employee.groupIds, g.id] }, null);
    }
    toast.success(group ? 'Grupa je ažurirana' : 'Grupa je kreirana', `${g.name} · ${emps.length} zaposlenih`);
    onClose();
  };
  const empOptions = scope.employees.filter((e) => e.customerId === f.customerId).map((e) => ({ value: e.id, label: `${e.firstName} ${e.lastName}`, hint: e.position }));
  return (
    <Modal open={open} onClose={onClose} icon={FolderTree} title={group ? `Izmena grupe ${group.name}` : 'Nova grupa vozila'} footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" onClick={save}>Sačuvaj</Button></>}>
      <div className="space-y-3">
        <Field label="Naziv grupe" required error={touched ? err : null}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="npr. Servis Novi Sad" autoFocus /></Field>
        {scope.customers.length > 1 && !group && (
          <Field label="Klijent"><Select value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })}>{scope.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        )}
        <Field label="Boja">
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => <button key={c} onClick={() => setF({ ...f, color: c })} className={cn('h-7 w-7 rounded-lg transition', f.color === c && 'ring-2 ring-offset-2 ring-brand-500 dark:ring-offset-slate-900')} style={{ background: c }} />)}
          </div>
        </Field>
        <Field label="Opis"><Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Dodeljeni zaposleni" hint="Zaposleni dobijaju pristup vozilima ove grupe u skladu sa svojom ulogom"><MultiSelect options={empOptions} value={emps} onChange={setEmps} placeholder="Izaberite zaposlene…" /></Field>
      </div>
    </Modal>
  );
}

function DeleteGroupModal({ group, onClose }: { group: Group | null; onClose: () => void }) {
  const db = useDb((s) => s.db);
  const scope = useScope();
  const remove = useDb((s) => s.remove);
  const moveVehicle = useDb((s) => s.moveVehicle);
  const upsert = useDb((s) => s.upsert);
  const [target, setTarget] = useState('');
  useEffect(() => setTarget(''), [group?.id]);
  if (!group) return null;
  const vs = db.vehicles.filter((v) => v.groupId === group.id);
  const targets = scope.groups.filter((g) => g.customerId === group.customerId && g.id !== group.id);
  const go = () => {
    if (vs.length && !target) return;
    for (const v of vs) if (!moveVehicle(v.id, target)) return;
    for (const e of db.employees.filter((x) => x.groupIds.includes(group.id))) upsert('employees', { ...e, groupIds: e.groupIds.filter((x) => x !== group.id) }, null);
    if (remove('groups', group.id, 'groups.manage', `Obrisana grupa „${group.name}”`)) {
      toast.success('Grupa obrisana', vs.length ? `${vs.length} vozila premešteno u ${targets.find((t) => t.id === target)?.name}` : undefined);
      onClose();
    }
  };
  return (
    <Modal open onClose={onClose} icon={Trash2} size="sm" title={`Obrisati grupu „${group.name}”?`} footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="danger" disabled={vs.length > 0 && !target} onClick={go}>Obriši grupu</Button></>}>
      {vs.length ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">Grupa sadrži <b>{vs.length} vozila</b>. Izaberite grupu u koju će vozila biti premeštena.</p>
          <Select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">— izaberite grupu —</option>
            {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </div>
      ) : (
        <p className="text-sm text-slate-600 dark:text-slate-300">Grupa je prazna i biće trajno obrisana.</p>
      )}
    </Modal>
  );
}

function MoveVehicleModal({ state, onClose }: { state: { vehicleId: string } | null; onClose: () => void }) {
  const scope = useScope();
  const lk = useLookups();
  const moveVehicle = useDb((s) => s.moveVehicle);
  const [vid, setVid] = useState('');
  const [gid, setGid] = useState('');
  useEffect(() => {
    setVid(state?.vehicleId ?? '');
    setGid('');
  }, [state]);
  if (!state) return null;
  const v = scope.vehicles.find((x) => x.id === vid);
  const targets = scope.groups.filter((g) => !v || (g.customerId === v.customerId && g.id !== v.groupId));
  return (
    <Modal
      open
      onClose={onClose}
      icon={ArrowRightLeft}
      size="sm"
      title="Premeštanje vozila"
      footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" disabled={!vid || !gid} onClick={() => { if (moveVehicle(vid, gid)) { toast.success('Vozilo premešteno', `${v?.registration} → ${lk.groups.get(gid)?.name}`); onClose(); } }}>Premesti</Button></>}
    >
      <div className="space-y-3">
        <Field label="Vozilo"><Select value={vid} onChange={(e) => { setVid(e.target.value); setGid(''); }}><option value="">— izaberite —</option>{scope.vehicles.map((x) => <option key={x.id} value={x.id}>{x.registration} ({lk.groups.get(x.groupId)?.name})</option>)}</Select></Field>
        <Field label="Nova grupa"><Select value={gid} onChange={(e) => setGid(e.target.value)} disabled={!vid}><option value="">— izaberite —</option>{targets.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select></Field>
        {v && <div className="flex items-center gap-2 text-xs text-slate-500"><Car size={13} /> Trenutna grupa: <b>{lk.groups.get(v.groupId)?.name}</b></div>}
      </div>
    </Modal>
  );
}
