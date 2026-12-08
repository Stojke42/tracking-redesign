import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRightLeft, Car, Copy, Eye, Share2, X, FolderTree, GripVertical, LayoutGrid, Lock, Pencil, Plus, Table2, Trash2, Users } from 'lucide-react';
import { Badge, Button, Card, Checkbox, DataTable, Field, Input, Modal, MultiSelect, PageHeader, Segmented, Select, Textarea, cn, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { useLive } from '@/store/live';
import { toast } from '@/store/toast';
import { ROLE_LABELS, VEHICLE_TYPE_ICONS } from '@/lib/labels';
import { inGroup } from '@/lib/scope';
import { uid } from '@/lib/format';
import { VehicleStatusBadge } from '@/components/tracking/VehicleTree';
import type { Employee, Group, Vehicle } from '@/types';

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
  const [dropped, setDropped] = useState<{ vehicleId: string; fromGroupId: string; toGroupId: string } | null>(null);
  const setVehicleInGroup = useDb((s) => s.setVehicleInGroup);
  const canManage = scope.can('groups.manage');

  const stats = (g: Group) => {
    const vs = db.vehicles.filter((v) => inGroup(v, g.id) && scope.vehicleIds.has(v.id));
    const emps = db.employees.filter((e) => e.groupIds.includes(g.id));
    const active = vs.filter((v) => v.gpsDeviceId && v.status === 'active').length;
    const moving = vs.filter((v) => positions[v.id]?.state === 'moving').length;
    return { vs, emps, active, inactive: vs.length - active, moving };
  };

  const onDrop = (groupId: string, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const vid = e.dataTransfer.getData('text/vehicle');
    const from = e.dataTransfer.getData('text/from-group');
    const v = db.vehicles.find((x) => x.id === vid);
    if (!v || from === groupId) return;
    setDropped({ vehicleId: vid, fromGroupId: from || v.groupId, toGroupId: groupId });
  };

  const byCustomer = useMemo(() => {
    const m = new Map<string, Group[]>();
    for (const g of scope.groups) m.set(g.customerId, [...(m.get(g.customerId) ?? []), g]);
    return Array.from(m.entries());
  }, [scope.groups]);

  const tableCols: Column<Group>[] = [
    { key: 'name', header: 'Grupa', render: (g) => <span className="flex items-center gap-2 font-semibold"><span className="h-3 w-3 rounded-sm" style={{ background: g.color }} />{g.name}</span>, sortValue: (g) => g.name },
    { key: 'customer', header: 'Klijent', render: (g) => lk.customers.get(g.customerId)?.name, sortValue: (g) => lk.customers.get(g.customerId)?.name },
    { key: 'vehicles', header: 'Vozila', render: (g) => stats(g).vs.length, sortValue: (g) => stats(g).vs.length, align: 'right' },
    { key: 'emps', header: 'Zaposleni', render: (g) => stats(g).emps.length, sortValue: (g) => stats(g).emps.length, align: 'right' },
    { key: 'active', header: 'Aktivna', render: (g) => <Badge tone="green">{stats(g).active}</Badge>, align: 'right' },
    { key: 'inactive', header: 'Neaktivna / bez GPS', render: (g) => <Badge tone={stats(g).inactive ? 'amber' : 'slate'}>{stats(g).inactive}</Badge>, align: 'right' },
    { key: 'desc', header: 'Opis', render: (g) => <span className="block max-w-xs truncate text-slate-500">{g.description}</span>, hideOnMobile: true },
    ...(canManage ? [{ key: 'act', header: '', align: 'right' as const, render: (g: Group) => <div className="flex justify-end gap-1"><Button size="icon-sm" variant="ghost" icon={Pencil} onClick={(e) => { e.stopPropagation(); setEdit(g); }} aria-label={`Izmeni grupu ${g.name}`} title="Izmeni" /><Button size="icon-sm" variant="ghost" icon={Trash2} onClick={(e) => { e.stopPropagation(); setDel(g); }} aria-label={`Obriši grupu ${g.name}`} title="Obriši" /></div> }] : []),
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
                        <div className="font-semibold text-primary">{g.name}</div>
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
                          <div className="text-base font-semibold text-primary">{n as number}</div>
                          <div className="text-xs uppercase tracking-wide text-slate-400">{l as string}</div>
                        </div>
                      ))}
                    </div>
                    <ul className="max-h-72 flex-1 space-y-0.5 overflow-y-auto p-2">
                      {s.vs.length === 0 && <li className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-700">Prevucite vozila ovde</li>}
                      {s.vs.map((v) => {
                        const I = VEHICLE_TYPE_ICONS[v.type];
                        const home = v.groupId === g.id;
                        const draggable = canManage && !scope.sharedVehicleIds.has(v.id);
                        const movable = draggable && home;
                        return (
                          <li
                            key={v.id}
                            draggable={draggable}
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/vehicle', v.id);
                              e.dataTransfer.setData('text/from-group', g.id);
                            }}
                            className={cn('group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-primary_hover/60', draggable && 'cursor-grab active:cursor-grabbing')}
                          >
                            {canManage && (draggable ? <GripVertical size={14} className="text-slate-300" /> : <span className="w-3.5" />)}
                            {!home && <Share2 size={13} className="shrink-0 text-violet-500" aria-label="kopija – vozilo je i u drugoj grupi" />}
                            <I size={15} className="text-slate-400" />
                            <button onClick={() => nav(`/garage/vehicles/${v.id}`)} className="text-sm font-semibold text-slate-800 hover:text-brand-600 dark:text-slate-100">{v.registration}</button>
                            <span className="truncate text-xs text-slate-400">{home ? v.name : v.customerId !== g.customerId ? `deljeno · ${lk.customers.get(v.customerId)?.name}` : `i u grupi ${lk.groups.get(v.groupId)?.name}`}</span>
                            <span className="ml-auto"><VehicleStatusBadge live={positions[v.id]} compact /></span>
                            {movable && <Button size="xs" variant="ghost" icon={ArrowRightLeft} className="opacity-0 group-hover:opacity-100" onClick={() => setMove({ vehicleId: v.id })} title="Premesti" />}
                            {draggable && !home && (
                              <Button
                                size="xs"
                                variant="ghost"
                                icon={X}
                                className="opacity-0 group-hover:opacity-100"
                                onClick={() => setVehicleInGroup(v.id, g.id, false) && toast.success('Vozilo uklonjeno iz grupe', `${v.registration} ostaje u grupi ${lk.groups.get(v.groupId)?.name}`)}
                                title={`Ukloni iz grupe ${g.name} (ostaje u glavnoj grupi)`}
                                aria-label={`Ukloni ${v.registration} iz grupe ${g.name}`}
                              />
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {s.emps.length > 0 && (
                      <div className="flex items-center gap-1.5 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800">
                        <Users size={13} />
                        <span className="truncate">{s.emps.map((e) => `${e.firstName} ${e.lastName}`).join(', ')}</span>
                        {Object.values(g.vehicleExclusions ?? {}).some((x) => x.length) && (
                          <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-amber-700 dark:text-amber-400" title="Neki zaposleni ne vide sva vozila ove grupe – detalji u izmeni grupe">
                            <Lock size={12} />ograničen pristup
                          </span>
                        )}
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
      <DropChoiceModal state={dropped} onClose={() => setDropped(null)} />
    </PageContainer>
  );
}

function GroupFormModal({ open, group, onClose }: { open: boolean; group: Group | null; onClose: () => void }) {
  const scope = useScope();
  const db = useDb((s) => s.db);
  const upsert = useDb((s) => s.upsert);
  const [f, setF] = useState<Group>({ id: '', customerId: '', name: '', color: COLORS[0], description: '' });
  const [emps, setEmps] = useState<string[]>([]);
  const [excl, setExcl] = useState<Record<string, string[]>>({});
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!open) return;
    setF(group ?? { id: '', customerId: scope.customers[0]?.id ?? '', name: '', color: COLORS[scope.groups.length % COLORS.length], description: '' });
    setEmps(group ? db.employees.filter((e) => e.groupIds.includes(group.id)).map((e) => e.id) : []);
    setExcl(group?.vehicleExclusions ?? {});
    setTouched(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group?.id]);
  const dup = db.groups.some((g) => g.customerId === f.customerId && g.name.trim().toLowerCase() === f.name.trim().toLowerCase() && g.id !== f.id);
  const err = !f.name.trim() ? 'Unesite naziv grupe' : dup ? 'Grupa sa ovim nazivom već postoji' : null;
  const save = () => {
    setTouched(true);
    if (err) return;
    const groupVehicleIds = new Set(groupVehicles.map((v) => v.id));
    // keep restrictions of vehicles this editor can't see; drop users that left the group or can't be restricted
    const exclusions: Record<string, string[]> = {};
    for (const [eid, ids] of Object.entries(excl)) {
      const e = db.employees.find((x) => x.id === eid);
      if (!e || !emps.includes(eid) || !MATRIX_ROLES.includes(e.role)) continue;
      const keep = [...ids.filter((id) => groupVehicleIds.has(id)), ...(group?.vehicleExclusions?.[eid] ?? []).filter((id) => !groupVehicleIds.has(id) && db.vehicles.some((v) => v.id === id && !!group && inGroup(v, group.id)))];
      if (keep.length) exclusions[eid] = Array.from(new Set(keep));
    }
    const { vehicleExclusions: _old, ...rest } = f;
    void _old;
    const g: Group = { ...rest, id: f.id || uid('g'), name: f.name.trim(), ...(Object.keys(exclusions).length ? { vehicleExclusions: exclusions } : {}) };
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
  const groupVehicles = group ? scope.vehicles.filter((v) => inGroup(v, group.id)).sort((a, b) => a.registration.localeCompare(b.registration)) : [];
  const members = emps.map((id) => db.employees.find((e) => e.id === id)).filter((e): e is Employee => !!e);
  return (
    <Modal open={open} onClose={onClose} icon={FolderTree} size={groupVehicles.length && members.some((e) => MATRIX_ROLES.includes(e.role)) ? (members.filter((e) => MATRIX_ROLES.includes(e.role)).length > 3 ? '2xl' : 'xl') : 'md'} title={group ? `Izmena grupe ${group.name}` : 'Nova grupa vozila'} footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" onClick={save}>Sačuvaj</Button></>}>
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
        {group && (
          <AccessMatrix vehicles={groupVehicles} members={members} excl={excl} onChange={setExcl} selfId={scope.user?.role === 'fleet_admin' ? scope.employee?.id ?? null : null} />
        )}
      </div>
    </Modal>
  );
}

/** Roles whose vehicle access comes from group membership and can be narrowed per vehicle. */
const MATRIX_ROLES: Employee['role'][] = ['fleet_admin', 'fleet_manager'];
const FIXED_ACCESS: Partial<Record<Employee['role'], string>> = {
  customer_admin: 'Vidi sva vozila klijenta',
  superadmin: 'Vidi sva vozila',
  gps_integrator: 'Vidi sva vozila klijenta',
  driver: 'Vidi samo vozilo koje vozi',
};

/** Users × vehicles of the group: which vehicle each user can see. */
function AccessMatrix({ vehicles, members, excl, onChange, selfId }: { vehicles: Vehicle[]; members: Employee[]; excl: Record<string, string[]>; onChange: (e: Record<string, string[]>) => void; selfId: string | null }) {
  const sees = (eid: string, vid: string) => !(excl[eid] ?? []).includes(vid);
  const editable = (e: Employee) => MATRIX_ROLES.includes(e.role) && e.id !== selfId;
  const cols = members.filter((e) => MATRIX_ROLES.includes(e.role));
  const fixed = members.filter((e) => !MATRIX_ROLES.includes(e.role));
  const editCols = cols.filter(editable);
  const set = (eid: string, vids: string[], on: boolean) => {
    const cur = new Set(excl[eid] ?? []);
    vids.forEach((v) => (on ? cur.delete(v) : cur.add(v)));
    onChange({ ...excl, [eid]: Array.from(cur) });
  };
  const setRow = (vid: string, on: boolean) => {
    const next = { ...excl };
    for (const e of editCols) {
      const cur = new Set(next[e.id] ?? []);
      if (on) cur.delete(vid);
      else cur.add(vid);
      next[e.id] = Array.from(cur);
    }
    onChange(next);
  };
  const restricted = editCols.filter((e) => vehicles.some((v) => !sees(e.id, v.id))).length;
  const fixedNote = fixed.length > 0 && (
    <p className="mt-1.5 text-xs text-tertiary">
      <Lock size={11} className="mr-1 inline" />
      Pristup određen ulogom: {fixed.map((e) => `${e.firstName} ${e.lastName} (${FIXED_ACCESS[e.role]?.toLowerCase() ?? ROLE_LABELS[e.role]})`).join(', ')}.
    </p>
  );
  if (!vehicles.length || !cols.length)
    return (
      <div className="rounded-lg border border-dashed border-secondary p-3 text-xs text-tertiary">
        <b className="text-secondary">Matrica vidljivosti vozila</b> se pojavljuje kada grupa ima vozila i dodeljene Fleet Manager / Fleet Manager Admin korisnike.
        {fixedNote}
      </div>
    );
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-baseline gap-x-2">
        <span className="text-sm font-medium text-secondary">Ko vidi koje vozilo</span>
        <span className="text-xs text-tertiary">
          Isključite polje da zaposleni ne vidi to vozilo (na mapi, u izveštajima, garaži i alarmima). Nova vozila u grupi vide svi.
          {restricted > 0 && <b className="ml-1 text-secondary">· ograničeno za {restricted} {restricted === 1 ? 'zaposlenog' : 'zaposlenih'}</b>}
        </span>
      </div>
      <div className="max-h-[46vh] overflow-auto rounded-lg ring-1 ring-secondary">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-10 bg-secondary">
            <tr>
              <th className="sticky left-0 z-20 border-b border-secondary bg-secondary px-3 py-2 text-left text-xs font-semibold text-tertiary">Vozilo</th>
              {cols.map((e) => {
                const ok = editable(e);
                const all = vehicles.every((v) => sees(e.id, v.id));
                const some = vehicles.some((v) => sees(e.id, v.id));
                return (
                  <th key={e.id} className="min-w-28 border-b border-l border-secondary px-2 py-2 text-center align-bottom font-normal">
                    <div className="text-xs font-semibold text-primary">{e.firstName} {e.lastName}</div>
                    <div className="mb-1 text-[11px] text-tertiary">{ROLE_LABELS[e.role]}</div>
                    {ok ? (
                      <Checkbox checked={all} indeterminate={!all && some} onChange={(on) => set(e.id, vehicles.map((v) => v.id), on)} />
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-quaternary" title="Sopstveni pristup ne možete da menjate">
                        <Lock size={11} />vi
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {vehicles.map((v) => {
              const rowAll = editCols.every((e) => sees(e.id, v.id));
              const rowSome = editCols.some((e) => sees(e.id, v.id));
              return (
                <tr key={v.id} className="hover:bg-primary_hover">
                  <td className="sticky left-0 z-[1] border-b border-secondary bg-primary px-3 py-1.5">
                    <div className="flex items-center gap-2">
                      {editCols.length > 0 && <Checkbox checked={rowAll} indeterminate={!rowAll && rowSome} onChange={(on) => setRow(v.id, on)} />}
                      <div className="min-w-0">
                        <div className="font-semibold whitespace-nowrap text-primary">{v.registration}</div>
                        <div className="truncate text-xs text-tertiary">{v.name}</div>
                      </div>
                    </div>
                  </td>
                  {cols.map((e) => (
                    <td key={e.id} className="border-b border-l border-secondary px-2 py-1.5 text-center">
                      {editable(e) ? (
                        <span className="inline-flex" title={`${e.firstName} ${e.lastName} ${sees(e.id, v.id) ? 'vidi' : 'ne vidi'} ${v.registration}`}>
                          <Checkbox checked={sees(e.id, v.id)} onChange={(on) => set(e.id, [v.id], on)} />
                        </span>
                      ) : (
sees(e.id, v.id) ? <Eye size={14} className="inline text-quaternary" aria-label="vidi" /> : <span className="text-quaternary" aria-label="ne vidi">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          <tfoot className="sticky bottom-0 bg-secondary">
            <tr>
              <td className="sticky left-0 bg-secondary px-3 py-1.5 text-xs font-medium text-tertiary">Vidi vozila</td>
              {cols.map((e) => (
                <td key={e.id} className="border-l border-secondary px-2 py-1.5 text-center text-xs tabular-nums text-tertiary">
                  {vehicles.filter((v) => sees(e.id, v.id)).length} / {vehicles.length}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      {fixedNote}
    </div>
  );
}

function DeleteGroupModal({ group, onClose }: { group: Group | null; onClose: () => void }) {
  const db = useDb((s) => s.db);
  const scope = useScope();
  const deleteGroup = useDb((s) => s.deleteGroup);
  const [target, setTarget] = useState('');
  useEffect(() => setTarget(''), [group?.id]);
  if (!group) return null;
  const vs = db.vehicles.filter((v) => v.groupId === group.id);
  const targets = scope.groups.filter((g) => g.customerId === group.customerId && g.id !== group.id);
  const go = () => {
    if (vs.length && !target) return;
    if (deleteGroup(group.id, target || null)) {
      toast.success('Grupa obrisana', vs.length ? `${vs.length} vozila premešteno u ${targets.find((t) => t.id === target)?.name}` : undefined);
      onClose();
    }
  };
  return (
    <Modal open onClose={onClose} icon={Trash2} size="sm" title={`Obrisati grupu „${group.name}”?`} footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="danger" disabled={vs.length > 0 && !target} onClick={go}>Obriši grupu</Button></>}>
      {vs.length ? (
        <div className="space-y-3">
          <p className="text-sm text-tertiary">Grupa sadrži <b>{vs.length} vozila</b>. Izaberite grupu u koju će vozila biti premeštena.</p>
          <Select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">— izaberite grupu —</option>
            {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </div>
      ) : (
        <p className="text-sm text-tertiary">Grupa je prazna i biće trajno obrisana.</p>
      )}
    </Modal>
  );
}

/** After a vehicle is dropped on another group: move it there, or copy it (show it in both groups). */
function DropChoiceModal({ state, onClose }: { state: { vehicleId: string; fromGroupId: string; toGroupId: string } | null; onClose: () => void }) {
  const db = useDb((s) => s.db);
  const lk = useLookups();
  const scope = useScope();
  const moveVehicle = useDb((s) => s.moveVehicle);
  const setVehicleInGroup = useDb((s) => s.setVehicleInGroup);
  if (!state) return null;
  const v = db.vehicles.find((x) => x.id === state.vehicleId);
  const from = lk.groups.get(state.fromGroupId);
  const to = lk.groups.get(state.toGroupId);
  if (!v || !from || !to) return null;
  const fromIsHome = v.groupId === from.id;
  const alreadyIn = inGroup(v, to.id);
  const otherCompany = to.customerId !== v.customerId;
  const canCopyOther = scope.user?.role === 'superadmin';
  const moveBlocked = otherCompany && (fromIsHome || to.id !== v.groupId) ? 'Vozilo ne može da se premesti u grupu druge kompanije – može samo da se kopira.' : null;
  const copyBlocked = alreadyIn ? `Vozilo se već prikazuje u grupi ${to.name}.` : otherCompany && !canCopyOther ? 'Kopiranje u grupu druge kompanije radi samo SuperAdmin.' : null;
  const doMove = () => {
    let ok: boolean;
    if (fromIsHome) ok = moveVehicle(v.id, to.id);
    // moving a copy: it leaves this group and appears in the target one (unless that is already its home group)
    else ok = (to.id === v.groupId || setVehicleInGroup(v.id, to.id, true)) && setVehicleInGroup(v.id, from.id, false);
    if (ok) toast.success('Vozilo premešteno', `${v.registration}: ${from.name} → ${to.name}`);
    onClose();
  };
  const doCopy = () => {
    if (setVehicleInGroup(v.id, to.id, true)) toast.success('Vozilo kopirano', `${v.registration} se prikazuje u grupama ${from.name} i ${to.name}`);
    onClose();
  };
  const Option = ({ icon: I, title, text, blocked, onClick, primary }: { icon: typeof Copy; title: string; text: string; blocked: string | null; onClick: () => void; primary?: boolean }) => (
    <button
      type="button"
      disabled={!!blocked}
      onClick={onClick}
      className={cn('flex w-full items-start gap-3 rounded-xl p-3.5 text-left ring-1 transition', blocked ? 'cursor-not-allowed opacity-55 ring-secondary' : primary ? 'ring-brand hover:bg-brand-primary' : 'ring-secondary hover:bg-primary_hover')}
    >
      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', primary ? 'bg-brand-solid text-white' : 'bg-secondary text-fg-secondary')}><I size={17} /></span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-primary">{title}</span>
        <span className="block text-xs text-tertiary">{blocked ?? text}</span>
      </span>
    </button>
  );
  return (
    <Modal open onClose={onClose} icon={ArrowRightLeft} size="sm" title={`${v.registration} → ${to.name}`} subtitle={`${v.name} · trenutno u grupi ${from.name}${otherCompany ? ` · ${lk.customers.get(to.customerId)?.name}` : ''}`} footer={<Button variant="outline" onClick={onClose}>Otkaži</Button>}>
      <div className="space-y-2.5">
        <Option icon={ArrowRightLeft} title="Premesti" text={`Vozilo napušta grupu ${from.name} i prelazi u grupu ${to.name}.`} blocked={moveBlocked} onClick={doMove} primary={!otherCompany} />
        <Option icon={Copy} title="Kopiraj" text={`Vozilo ostaje u grupi ${from.name} i prikazuje se i u grupi ${to.name}.`} blocked={copyBlocked} onClick={doCopy} primary={otherCompany} />
      </div>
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
        <Field label="Vozilo"><Select value={vid} onChange={(e) => { setVid(e.target.value); setGid(''); }}><option value="">— izaberite —</option>{scope.vehicles.filter((x) => !scope.sharedVehicleIds.has(x.id)).map((x) => <option key={x.id} value={x.id}>{x.registration} ({lk.groups.get(x.groupId)?.name})</option>)}</Select></Field>
        <Field label="Nova grupa"><Select value={gid} onChange={(e) => setGid(e.target.value)} disabled={!vid}><option value="">— izaberite —</option>{targets.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select></Field>
        {v && <div className="flex items-center gap-2 text-xs text-slate-500"><Car size={13} /> Trenutna grupa: <b>{lk.groups.get(v.groupId)?.name}</b></div>}
      </div>
    </Modal>
  );
}
