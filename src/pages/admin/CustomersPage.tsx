import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, Car, Cpu, FolderTree, Mail, Pencil, Phone, Plus, Power, Users } from 'lucide-react';
import { Badge, Button, Card, CardHeader, DataTable, EmptyState, Field, Input, KeyValue, Modal, PageHeader, Select, StatCard, Tabs, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useDb } from '@/store/db';
import { useSession } from '@/store/session';
import { confirmDialog, toast } from '@/store/toast';
import { fmtDate, uid } from '@/lib/format';
import { ROLE_LABELS, VEHICLE_TYPE_LABELS } from '@/lib/labels';
import { DeviceStatusBadge } from '@/components/telemetry/DeviceComponents';
import type { Customer } from '@/types';

export function CustomersPage() {
  const db = useDb((s) => s.db);
  const nav = useNavigate();
  const [edit, setEdit] = useState<Customer | null | 'new'>(null);
  const cols: Column<Customer>[] = [
    { key: 'name', header: 'Naziv', render: (c) => <div className="flex items-center gap-2.5"><div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-800 text-white"><Building2 size={15} /></div><div><div className="font-semibold text-slate-900 dark:text-white">{c.name}</div><div className="text-[11px] text-slate-400">PIB {c.pib}</div></div></div>, sortValue: (c) => c.name },
    { key: 'addr', header: 'Adresa', render: (c) => `${c.address}, ${c.city}`, hideOnMobile: true },
    { key: 'contact', header: 'Kontakt', render: (c) => <div><div>{c.contactPerson}</div><div className="text-[11px] text-slate-400">{c.email}</div></div> },
    { key: 'phone', header: 'Telefon', render: (c) => c.phone, hideOnMobile: true },
    { key: 'v', header: 'Vozila', render: (c) => db.vehicles.filter((v) => v.customerId === c.id && v.status === 'active').length, align: 'right' },
    { key: 'e', header: 'Zaposleni', render: (c) => db.employees.filter((e) => e.customerId === c.id).length, align: 'right' },
    { key: 'd', header: 'GPS', render: (c) => db.gpsDevices.filter((d) => d.customerId === c.id).length, align: 'right' },
    { key: 'plan', header: 'Paket', render: (c) => <Badge tone="violet">{c.plan}</Badge>, hideOnMobile: true },
    { key: 's', header: 'Status', render: (c) => <Badge tone={c.status === 'active' ? 'green' : 'slate'} dot>{c.status === 'active' ? 'Aktivan' : 'Neaktivan'}</Badge>, sortValue: (c) => c.status },
  ];
  return (
    <PageContainer>
      <PageHeader icon={Building2} title="Klijenti" subtitle="Administracija klijenata platforme i izolacija podataka" actions={<Button variant="primary" icon={Plus} onClick={() => setEdit('new')}>Novi klijent</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Building2} label="Klijenti" value={db.customers.length} hint={`${db.customers.filter((c) => c.status === 'active').length} aktivnih`} />
        <StatCard icon={Car} label="Vozila na platformi" value={db.vehicles.length} tone="green" />
        <StatCard icon={Cpu} label="GPS uređaji" value={db.gpsDevices.length} tone="violet" />
        <StatCard icon={Users} label="Zaposleni" value={db.employees.length} tone="amber" />
      </div>
      <DataTable rows={db.customers} columns={cols} rowKey={(c) => c.id} onRowClick={(c) => nav(`/customers/${c.id}`)} searchText={(c) => `${c.name} ${c.city} ${c.contactPerson} ${c.pib}`} />
      <CustomerFormModal open={edit !== null} customer={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />
    </PageContainer>
  );
}

export function CustomerFormModal({ open, customer, onClose }: { open: boolean; customer: Customer | null; onClose: () => void }) {
  const upsert = useDb((s) => s.upsert);
  const blank: Customer = { id: '', name: '', address: '', city: '', country: 'Srbija', contactPerson: '', email: '', phone: '', pib: '', status: 'active', createdAt: new Date().toISOString(), plan: 'Professional' };
  const [f, setF] = useState<Customer>(customer ?? blank);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setF(customer ?? blank);
      setTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customer?.id]);
  const errors = { name: !f.name.trim() ? 'Obavezno' : null, email: !/^\S+@\S+\.\S+$/.test(f.email) ? 'Neispravan email' : null, pib: !/^[A-Z]{0,2}\d{8,9}$/.test(f.pib) ? 'PIB: 9 cifara (ili HU + 8 cifara)' : null };
  const save = () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    const c = { ...f, id: f.id || uid('c') };
    if (upsert('customers', c, 'customers.manage', `${customer ? 'Izmenjen' : 'Kreiran'} klijent ${c.name}`)) {
      toast.success(customer ? 'Klijent ažuriran' : 'Klijent kreiran', c.name);
      onClose();
    }
  };
  const set = <K extends keyof Customer>(k: K, v: Customer[K]) => setF((s) => ({ ...s, [k]: v }));
  const e = (k: keyof typeof errors) => (touched ? errors[k] : null);
  return (
    <Modal open={open} onClose={onClose} icon={Building2} size="lg" title={customer ? `Izmena: ${customer.name}` : 'Novi klijent'} footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" onClick={save}>Sačuvaj</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Naziv firme" required error={e('name')} className="col-span-2"><Input value={f.name} onChange={(x) => set('name', x.target.value)} /></Field>
        <Field label="PIB" required error={e('pib')}><Input value={f.pib} onChange={(x) => set('pib', x.target.value.toUpperCase())} /></Field>
        <Field label="Paket"><Select value={f.plan} onChange={(x) => set('plan', x.target.value)}>{['Basic', 'Professional', 'Enterprise'].map((p) => <option key={p}>{p}</option>)}</Select></Field>
        <Field label="Adresa"><Input value={f.address} onChange={(x) => set('address', x.target.value)} /></Field>
        <Field label="Grad"><Input value={f.city} onChange={(x) => set('city', x.target.value)} /></Field>
        <Field label="Država"><Select value={f.country} onChange={(x) => set('country', x.target.value)}>{['Srbija', 'Mađarska', 'Hrvatska', 'BiH', 'Crna Gora'].map((p) => <option key={p}>{p}</option>)}</Select></Field>
        <Field label="Kontakt osoba"><Input value={f.contactPerson} onChange={(x) => set('contactPerson', x.target.value)} /></Field>
        <Field label="Email" required error={e('email')}><Input value={f.email} onChange={(x) => set('email', x.target.value)} /></Field>
        <Field label="Telefon"><Input value={f.phone} onChange={(x) => set('phone', x.target.value)} /></Field>
        <Field label="Status"><Select value={f.status} onChange={(x) => set('status', x.target.value as Customer['status'])}><option value="active">Aktivan</option><option value="inactive">Neaktivan</option></Select></Field>
      </div>
    </Modal>
  );
}

export function CustomerDetailPage() {
  const { id } = useParams();
  const db = useDb((s) => s.db);
  const patch = useDb((s) => s.patch);
  const setActive = useSession((s) => s.setActiveCustomer);
  const nav = useNavigate();
  const [tab, setTab] = useState<'overview' | 'groups' | 'users' | 'devices' | 'vehicles'>('overview');
  const [edit, setEdit] = useState(false);
  const c = db.customers.find((x) => x.id === id);
  if (!c) return <PageContainer><EmptyState icon={Building2} title="Klijent ne postoji" /></PageContainer>;
  const groups = db.groups.filter((g) => g.customerId === c.id);
  const employees = db.employees.filter((e) => e.customerId === c.id);
  const devices = db.gpsDevices.filter((d) => d.customerId === c.id);
  const vehicles = db.vehicles.filter((v) => v.customerId === c.id);
  const reg = (vid: string | null) => db.vehicles.find((v) => v.id === vid)?.registration ?? '—';
  return (
    <PageContainer>
      <button onClick={() => nav('/customers')} className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"><ArrowLeft size={14} /> Klijenti</button>
      <PageHeader
        icon={Building2}
        title={c.name}
        subtitle={`${c.address}, ${c.city} · klijent od ${fmtDate(c.createdAt)}`}
        actions={
          <>
            <Button variant="outline" icon={Power} onClick={async () => { const deact = c.status === 'active'; if (!deact || (await confirmDialog({ title: `Deaktivirati klijenta ${c.name}?`, description: 'Korisnici klijenta neće moći da pristupe platformi. Podaci ostaju sačuvani.', confirmLabel: 'Deaktiviraj' }))) patch('customers', c.id, { status: deact ? 'inactive' : 'active' }, 'customers.manage', `Klijent ${c.name} ${deact ? 'deaktiviran' : 'aktiviran'}`) && toast.success(deact ? 'Klijent deaktiviran' : 'Klijent aktiviran'); }}>{c.status === 'active' ? 'Deaktiviraj' : 'Aktiviraj'}</Button>
            <Button variant="outline" icon={Pencil} onClick={() => setEdit(true)}>Izmeni</Button>
            <Button variant="primary" icon={Building2} onClick={() => { setActive(c.id); toast.info(`Aktivni klijent: ${c.name}`, 'Svi moduli sada prikazuju samo podatke ovog klijenta.'); nav('/map'); }}>Prikaži kao aktivnog klijenta</Button>
          </>
        }
      />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Pregled' }, { id: 'groups', label: 'Grupe vozila', count: groups.length }, { id: 'vehicles', label: 'Vozila', count: vehicles.length }, { id: 'users', label: 'Korisnici', count: employees.length }, { id: 'devices', label: 'GPS uređaji', count: devices.length }]} />
      {tab === 'overview' && (
        <div className="grid gap-5 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="Podaci o klijentu" icon={Building2} />
            <KeyValue cols={3} items={[{ label: 'Naziv', value: c.name }, { label: 'PIB', value: c.pib }, { label: 'Paket', value: c.plan }, { label: 'Adresa', value: c.address }, { label: 'Grad', value: c.city }, { label: 'Država', value: c.country }, { label: 'Kontakt osoba', value: c.contactPerson }, { label: 'Email', value: <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 text-brand-600"><Mail size={12} />{c.email}</a> }, { label: 'Telefon', value: <span className="inline-flex items-center gap-1"><Phone size={12} />{c.phone}</span> }, { label: 'Status', value: <Badge tone={c.status === 'active' ? 'green' : 'slate'}>{c.status === 'active' ? 'Aktivan' : 'Neaktivan'}</Badge> }]} />
          </Card>
          <div className="grid grid-cols-2 gap-3">
            <StatCard icon={Car} label="Aktivna vozila" value={vehicles.filter((v) => v.status === 'active').length} />
            <StatCard icon={Users} label="Zaposleni" value={employees.length} tone="amber" />
            <StatCard icon={Cpu} label="GPS uređaji" value={devices.length} tone="violet" />
            <StatCard icon={FolderTree} label="Grupe" value={groups.length} tone="green" />
          </div>
        </div>
      )}
      {tab === 'groups' && <DataTable rows={groups} rowKey={(g) => g.id} hideSearch columns={[{ key: 'n', header: 'Grupa', render: (g) => <span className="flex items-center gap-2 font-semibold"><span className="h-3 w-3 rounded" style={{ background: g.color }} />{g.name}</span> }, { key: 'd', header: 'Opis', render: (g) => g.description }, { key: 'v', header: 'Vozila', render: (g) => vehicles.filter((v) => v.groupId === g.id).length, align: 'right' }, { key: 'e', header: 'Zaposleni', render: (g) => employees.filter((e) => e.groupIds.includes(g.id)).length, align: 'right' }]} />}
      {tab === 'vehicles' && <DataTable rows={vehicles} rowKey={(v) => v.id} searchText={(v) => v.registration} columns={[{ key: 'r', header: 'Registracija', render: (v) => <b>{v.registration}</b>, sortValue: (v) => v.registration }, { key: 'm', header: 'Model', render: (v) => v.name }, { key: 't', header: 'Tip', render: (v) => VEHICLE_TYPE_LABELS[v.type] }, { key: 'g', header: 'Grupa', render: (v) => groups.find((g) => g.id === v.groupId)?.name }, { key: 'gps', header: 'GPS', render: (v) => (v.gpsDeviceId ? <Badge tone="green">Da</Badge> : <Badge tone="amber">Ne</Badge>) }]} />}
      {tab === 'users' && <DataTable rows={employees} rowKey={(e) => e.id} searchText={(e) => `${e.firstName} ${e.lastName}`} columns={[{ key: 'n', header: 'Ime i prezime', render: (e) => <b>{e.firstName} {e.lastName}</b>, sortValue: (e) => e.lastName }, { key: 'r', header: 'Uloga', render: (e) => <Badge tone="blue">{ROLE_LABELS[e.role]}</Badge> }, { key: 'em', header: 'Email', render: (e) => e.email }, { key: 'g', header: 'Grupe', render: (e) => e.groupIds.map((g) => groups.find((x) => x.id === g)?.name).filter(Boolean).join(', ') }, { key: 's', header: 'Status', render: (e) => <Badge tone={e.status === 'active' ? 'green' : 'slate'}>{e.status === 'active' ? 'Aktivan' : 'Neaktivan'}</Badge> }]} />}
      {tab === 'devices' && <DataTable rows={devices} rowKey={(d) => d.id} searchText={(d) => d.imei} columns={[{ key: 'm', header: 'Model', render: (d) => <b>{d.model}</b> }, { key: 'i', header: 'IMEI', render: (d) => <span className="font-mono text-xs">{d.imei}</span> }, { key: 'v', header: 'Vozilo', render: (d) => reg(d.vehicleId) }, { key: 'f', header: 'Firmware', render: (d) => d.firmware }, { key: 's', header: 'Status', render: (d) => <DeviceStatusBadge status={d.status} /> }]} />}
      <CustomerFormModal open={edit} customer={c} onClose={() => setEdit(false)} />
    </PageContainer>
  );
}
