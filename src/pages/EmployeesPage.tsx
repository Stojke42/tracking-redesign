import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, UserPlus, Users, UserX, ShieldCheck } from 'lucide-react';
import { Avatar, Badge, Button, Checkbox, DataTable, Field, Input, Modal, MultiSelect, PageHeader, Select, StatCard, Tabs, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope, useScopedRoutes } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { toast } from '@/store/toast';
import { ROLE_LABELS } from '@/lib/labels';
import { GRANTABLE_PERMISSIONS, PERMISSION_LABELS, ROLE_PERMISSIONS, assignableRoles } from '@/lib/permissions';
import { fmtRelative, uid } from '@/lib/format';
import type { Employee, Permission, RoleKey } from '@/types';
import { DAY_SHORT, DEFAULT_SCHEDULE, fmtSchedule, isWithinWork } from '@/lib/workHours';
import { Clock } from 'lucide-react';

export function useLastActivity() {
  const routes = useScopedRoutes();
  return (empId: string) => {
    let last = '';
    for (const r of routes) if (r.driverId === empId && r.end > last) last = r.end;
    return last || null;
  };
}

export function EmployeesPage() {
  const scope = useScope();
  const lk = useLookups();
  const db = useDb((s) => s.db);
  const nav = useNavigate();
  const last = useLastActivity();
  const [edit, setEdit] = useState<Employee | null | 'new'>(null);
  const [role, setRole] = useState('');
  const [group, setGroup] = useState('');
  const [status, setStatus] = useState('');
  const [work, setWork] = useState('');
  const canManage = scope.can('employees.manage');
  const rows = scope.employees.filter((e) => (!role || e.role === role) && (!group || e.groupIds.includes(group)) && (!status || e.status === status) && (!work || isWithinWork(e.workSchedule, Date.now()) === (work === 'in')));
  const vehiclesOf = (e: Employee) => db.vehicles.filter((v) => v.defaultDriverId === e.id || db.driverIdentifications.some((i) => i.vehicleId === v.id && i.activeDriverId === e.id));
  const cols: Column<Employee>[] = [
    { key: 'name', header: 'Ime i prezime', render: (e) => <div className="flex items-center gap-2.5"><Avatar name={`${e.firstName} ${e.lastName}`} size={30} color={e.status === 'inactive' ? '#94a3b8' : '#2b7fff'} /><div><div className="font-semibold text-primary">{e.firstName} {e.lastName}</div><div className="text-xs text-slate-400">{e.position}</div></div></div>, sortValue: (e) => `${e.lastName} ${e.firstName}` },
    { key: 'customer', header: 'Klijent', render: (e) => lk.customers.get(e.customerId)?.name, hideOnMobile: true },
    { key: 'group', header: 'Grupe', render: (e) => <div className="flex flex-wrap gap-1">{e.groupIds.map((g) => lk.groups.get(g)).filter(Boolean).map((g) => <Badge key={g!.id}>{g!.name}</Badge>)}</div> },
    { key: 'role', header: 'Uloga', render: (e) => <Badge tone={e.role === 'driver' ? 'slate' : 'blue'}>{ROLE_LABELS[e.role]}</Badge>, sortValue: (e) => e.role },
    {
      key: 'work',
      header: 'Radno vreme',
      render: (e) => {
        const now = isWithinWork(e.workSchedule, Date.now());
        return (
          <div className="whitespace-nowrap">
            <div className="text-sm text-secondary">{fmtSchedule(e.workSchedule)}</div>
            {now !== null && <div className={now ? 'text-xs text-success-primary' : 'text-xs text-quaternary'}>{now ? 'Sada na poslu' : 'Van radnog vremena'}</div>}
          </div>
        );
      },
      sortValue: (e) => (e.workSchedule ? `${e.workSchedule.from}${e.workSchedule.to}` : 'zz'),
    },
    { key: 'veh', header: 'Vozila', render: (e) => vehiclesOf(e).map((v) => v.registration).join(', ') || '—', hideOnMobile: true },
    { key: 'rfid', header: 'RFID', render: (e) => { const c = e.rfidCardId ? db.inventory.find((i) => i.id === e.rfidCardId) : null; return c ? <span className="font-mono text-xs">{c.identifier}</span> : <span className="text-slate-300">—</span>; }, hideOnMobile: true },
    { key: 'status', header: 'Nalog', render: (e) => <Badge tone={e.status === 'active' ? 'green' : 'slate'} dot>{e.status === 'active' ? 'Aktivan' : 'Deaktiviran'}</Badge>, sortValue: (e) => e.status },
    { key: 'last', header: 'Poslednja aktivnost', render: (e) => fmtRelative(last(e.id)), sortValue: (e) => last(e.id) ?? '', hideOnMobile: true },
  ];
  return (
    <PageContainer>
      <PageHeader icon={Users} title="Zaposleni" subtitle="Korisnici, vozači, uloge, RFID kartice i dodeljena vozila" actions={canManage && <Button variant="primary" icon={UserPlus} onClick={() => setEdit('new')}>Novi zaposleni</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Users} label="Ukupno" value={scope.employees.length} tone="blue" />
        <StatCard icon={Users} label="Vozači" value={scope.employees.filter((e) => e.role === 'driver').length} tone="slate" />
        <StatCard icon={ShieldCheck} label="Menadžeri i admini" value={scope.employees.filter((e) => e.role !== 'driver').length} tone="violet" />
        <StatCard icon={UserX} label="Deaktivirani" value={scope.employees.filter((e) => e.status === 'inactive').length} tone="red" />
      </div>
      <DataTable
        rows={rows}
        columns={cols}
        rowKey={(e) => e.id}
        onRowClick={(e) => nav(`/employees/${e.id}`)}
        searchText={(e) => `${e.firstName} ${e.lastName} ${e.email} ${e.position}`}
        searchPlaceholder="Ime, email, pozicija…"
        toolbar={
          <>
            <Select inputSize="sm" value={role} onChange={(e) => setRole(e.target.value)} className="w-44!"><option value="">Sve uloge</option>{(['customer_admin', 'fleet_admin', 'fleet_manager', 'driver'] as RoleKey[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</Select>
            <Select inputSize="sm" value={group} onChange={(e) => setGroup(e.target.value)} className="w-40!"><option value="">Sve grupe</option>{scope.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select>
            <Select inputSize="sm" value={work} onChange={(e) => setWork(e.target.value)} className="w-44!" aria-label="Radno vreme"><option value="">Svi (radno vreme)</option><option value="in">Sada na poslu</option><option value="out">Sada van radnog vremena</option></Select>
            <Select inputSize="sm" value={status} onChange={(e) => setStatus(e.target.value)} className="w-36!"><option value="">Svi nalozi</option><option value="active">Aktivni</option><option value="inactive">Deaktivirani</option></Select>
          </>
        }
      />
      <EmployeeFormModal open={edit !== null} employee={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={(e) => edit === 'new' && nav(`/employees/${e.id}`)} />
    </PageContainer>
  );
}

export function EmployeeFormModal({ open, employee, onClose, onSaved }: { open: boolean; employee: Employee | null; onClose: () => void; onSaved?: (e: Employee) => void }) {
  const scope = useScope();
  const db = useDb((s) => s.db);
  const upsert = useDb((s) => s.upsert);
  const patch = useDb((s) => s.patch);
  const [tab, setTab] = useState<'basic' | 'work' | 'role' | 'assign'>('basic');
  const blank = (): Employee => ({ id: '', customerId: scope.customers[0]?.id ?? '', firstName: '', lastName: '', role: 'driver', groupIds: scope.groups[0] ? [scope.groups[0].id] : [], position: '', email: '', phone: '', status: 'active', rfidCardId: null, homeGeofenceId: null, extraPermissions: [], licenseCategories: ['B'], hiredAt: new Date().toISOString(), address: '', birthDate: '1990-01-01T00:00:00.000Z', workSchedule: DEFAULT_SCHEDULE });
  const [f, setF] = useState<Employee>(employee ?? blank());
  const [vehicleIds, setVehicleIds] = useState<string[]>([]);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!open) return;
    setF(employee ?? blank());
    setVehicleIds(employee ? db.vehicles.filter((v) => v.defaultDriverId === employee.id).map((v) => v.id) : []);
    setTab('basic');
    setTouched(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, employee?.id]);
  const roles = assignableRoles(scope.user!.role);
  const isSelf = employee && scope.employee?.id === employee.id;
  const errors = {
    firstName: !f.firstName.trim() ? 'Obavezno' : null,
    lastName: !f.lastName.trim() ? 'Obavezno' : null,
    email: !/^\S+@\S+\.\S+$/.test(f.email) ? 'Neispravna email adresa' : db.employees.some((e) => e.email === f.email && e.id !== f.id) ? 'Email je već u upotrebi' : null,
    groups: f.role !== 'customer_admin' && !f.groupIds.length ? 'Dodelite bar jednu grupu' : null,
    work: f.workSchedule && (!f.workSchedule.days.length || !f.workSchedule.from || !f.workSchedule.to || f.workSchedule.from === f.workSchedule.to) ? 'Izaberite bar jedan dan i različito vreme početka i kraja' : null,
  };
  const rfidOptions = db.inventory.filter((i) => i.category === 'rfid_cards' && i.customerId === f.customerId && (!i.employeeId || i.employeeId === f.id));
  const save = () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) {
      setTab(errors.work && !errors.firstName && !errors.lastName && !errors.email && !errors.groups ? 'work' : 'basic');
      return;
    }
    if (isSelf && employee && f.role !== employee.role) {
      toast.error('Nije dozvoljeno', 'Ne možete menjati sopstvenu ulogu ili proširiti sopstveni opseg pristupa.');
      return;
    }
    const e: Employee = { ...f, id: f.id || uid('e'), groupIds: f.role === 'customer_admin' ? db.groups.filter((g) => g.customerId === f.customerId).map((g) => g.id) : f.groupIds };
    if (!upsert('employees', e, 'employees.manage', `${employee ? 'Izmenjen' : 'Kreiran'} zaposleni ${e.firstName} ${e.lastName}`)) return;
    // RFID linkage
    for (const card of db.inventory.filter((i) => i.category === 'rfid_cards' && (i.employeeId === e.id || i.id === e.rfidCardId))) {
      const want = card.id === e.rfidCardId;
      if (want && card.employeeId !== e.id) patch('inventory', card.id, { employeeId: e.id, status: 'active', name: `RFID kartica – ${e.firstName} ${e.lastName}` }, null);
      if (!want && card.employeeId === e.id) patch('inventory', card.id, { employeeId: null, status: 'stock' }, null);
    }
    // default vehicle assignment
    for (const v of db.vehicles.filter((x) => scope.vehicleIds.has(x.id))) {
      const want = vehicleIds.includes(v.id);
      if (want && v.defaultDriverId !== e.id) patch('vehicles', v.id, { defaultDriverId: e.id }, null);
      if (!want && v.defaultDriverId === e.id) patch('vehicles', v.id, { defaultDriverId: null }, null);
    }
    toast.success(employee ? 'Zaposleni ažuriran' : 'Zaposleni kreiran', `${e.firstName} ${e.lastName} · ${ROLE_LABELS[e.role]}`);
    onSaved?.(e);
    onClose();
  };
  const set = <K extends keyof Employee>(k: K, v: Employee[K]) => setF((s) => ({ ...s, [k]: v }));
  const err = (k: keyof typeof errors) => (touched ? errors[k] : null);
  return (
    <Modal open={open} onClose={onClose} icon={Plus} size="lg" title={employee ? `Izmena: ${employee.firstName} ${employee.lastName}` : 'Novi zaposleni'} footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" onClick={save}>Sačuvaj</Button></>}>
      <Tabs className="-mt-2 mb-4" value={tab} onChange={setTab} tabs={[{ id: 'basic', label: 'Osnovni podaci' }, { id: 'work', label: 'Radno vreme' }, { id: 'role', label: 'Uloga i prava' }, { id: 'assign', label: 'Grupe, RFID i vozila' }]} />
      {tab === 'basic' && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ime" required error={err('firstName')}><Input value={f.firstName} onChange={(e) => set('firstName', e.target.value)} /></Field>
          <Field label="Prezime" required error={err('lastName')}><Input value={f.lastName} onChange={(e) => set('lastName', e.target.value)} /></Field>
          <Field label="Email" required error={err('email')}><Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
          <Field label="Telefon"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
          <Field label="Pozicija"><Input value={f.position} onChange={(e) => set('position', e.target.value)} /></Field>
          <Field label="Datum zaposlenja"><Input type="date" value={f.hiredAt.slice(0, 10)} onChange={(e) => e.target.value && set('hiredAt', new Date(e.target.value).toISOString())} /></Field>
          <Field label="Adresa" className="col-span-2"><Input value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
          <Field label="Vozačke kategorije"><MultiSelect options={['AM', 'A', 'B', 'BE', 'C', 'CE', 'D', 'F'].map((c) => ({ value: c, label: c }))} value={f.licenseCategories} onChange={(v) => set('licenseCategories', v)} /></Field>
          <Field label="Status naloga"><Select value={f.status} onChange={(e) => set('status', e.target.value as Employee['status'])}><option value="active">Aktivan</option><option value="inactive">Deaktiviran</option></Select></Field>
          {scope.customers.length > 1 && !employee && <Field label="Klijent" className="col-span-2"><Select value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value, groupIds: [] })}>{scope.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>}
        </div>
      )}
      {tab === 'work' && (
        <div className="space-y-4">
          <p className="text-sm text-tertiary">Radno vreme se koristi kod specijalnih lokacija i detekcije: ulasci u zone i vožnje van radnog vremena posebno se označavaju, a alarmi za zone mogu da se ograniče samo na vreme van radnog vremena.</p>
          <Checkbox checked={!!f.workSchedule} onChange={(v) => set('workSchedule', v ? DEFAULT_SCHEDULE : null)} label={<span className="text-sm">Zaposleni ima definisano radno vreme</span>} />
          {f.workSchedule && (
            <>
              <Field label="Radni dani" error={err('work')}>
                <div className="flex flex-wrap gap-1.5">
                  {DAY_SHORT.map((d, i) => {
                    const day = i + 1;
                    const on = f.workSchedule!.days.includes(day);
                    return (
                      <button key={d} type="button" aria-pressed={on} onClick={() => set('workSchedule', { ...f.workSchedule!, days: on ? f.workSchedule!.days.filter((x) => x !== day) : [...f.workSchedule!.days, day].sort() })} className={on ? 'rounded-lg bg-brand-solid px-3 py-1.5 text-sm font-semibold text-white' : 'rounded-lg px-3 py-1.5 text-sm text-secondary ring-1 ring-primary ring-inset hover:bg-primary_hover'}>
                        {d}
                      </button>
                    );
                  })}
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Početak"><Input type="time" value={f.workSchedule.from} onChange={(e) => set('workSchedule', { ...f.workSchedule!, from: e.target.value })} /></Field>
                <Field label="Kraj" hint={f.workSchedule.to < f.workSchedule.from ? 'Noćna smena – završava se narednog dana' : undefined}><Input type="time" value={f.workSchedule.to} onChange={(e) => set('workSchedule', { ...f.workSchedule!, to: e.target.value })} /></Field>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-sm text-secondary"><Clock size={15} aria-hidden /> {fmtSchedule(f.workSchedule)}</div>
            </>
          )}
        </div>
      )}
      {tab === 'role' && (
        <div className="space-y-4">
          <Field label="Uloga" hint={isSelf ? 'Ne možete menjati sopstvenu ulogu' : 'Možete dodeliti samo uloge niže ili jednake vašoj'}>
            <Select value={f.role} disabled={!!isSelf} onChange={(e) => set('role', e.target.value as RoleKey)}>
              {Array.from(new Set([...roles, f.role])).map((r) => <option key={r} value={r} disabled={!roles.includes(r)}>{ROLE_LABELS[r]}</option>)}
            </Select>
          </Field>
          <div>
            <div className="mb-2 text-xs font-medium text-tertiary">Podrazumevana prava uloge</div>
            <div className="flex flex-wrap gap-1">{ROLE_PERMISSIONS[f.role].map((p) => <Badge key={p} tone="blue">{PERMISSION_LABELS[p]}</Badge>)}</div>
          </div>
          {(f.role === 'fleet_manager' || f.role === 'fleet_admin') && (
            <div>
              <div className="mb-2 text-xs font-medium text-tertiary">Dodatna prava</div>
              <div className="grid grid-cols-2 gap-2">
                {GRANTABLE_PERMISSIONS.filter((p) => !ROLE_PERMISSIONS[f.role].includes(p)).map((p) => (
                  <Checkbox key={p} checked={f.extraPermissions.includes(p)} disabled={!scope.can(p) || !!isSelf} onChange={(v) => set('extraPermissions', v ? [...f.extraPermissions, p] : f.extraPermissions.filter((x) => x !== p) as Permission[])} label={<span className="text-sm">{PERMISSION_LABELS[p]}</span>} />
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-400">Možete dodeliti samo prava koja i sami imate.</p>
            </div>
          )}
        </div>
      )}
      {tab === 'assign' && (
        <div className="space-y-3">
          {f.role !== 'customer_admin' ? (
            <Field label="Grupe" error={err('groups')}><MultiSelect options={scope.groups.filter((g) => g.customerId === f.customerId).map((g) => ({ value: g.id, label: g.name }))} value={f.groupIds} onChange={(v) => set('groupIds', v)} /></Field>
          ) : (
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800">Customer Admin automatski vidi sve grupe svog klijenta.</p>
          )}
          <Field label="RFID kartica">
            <Select value={f.rfidCardId ?? ''} onChange={(e) => set('rfidCardId', e.target.value || null)}>
              <option value="">— bez kartice —</option>
              {rfidOptions.map((c) => <option key={c.id} value={c.id}>{c.identifier} {c.employeeId ? '(trenutna)' : '(slobodna)'}</option>)}
            </Select>
          </Field>
          <Field label="Podrazumevani vozač za vozila"><MultiSelect options={scope.vehicles.filter((v) => v.customerId === f.customerId).map((v) => ({ value: v.id, label: v.registration, hint: v.name }))} value={vehicleIds} onChange={setVehicleIds} /></Field>
        </div>
      )}
    </Modal>
  );
}
