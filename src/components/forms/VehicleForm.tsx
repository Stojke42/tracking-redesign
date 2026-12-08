import { useEffect, useState } from 'react';
import { Car } from 'lucide-react';
import { Button, Field, Input, Modal, MultiSelect, Select, Switch, Textarea } from '@/components/ui';
import { useDb } from '@/store/db';
import { useScope } from '@/hooks/useScope';
import { toast } from '@/store/toast';
import { VEHICLE_TYPE_LABELS } from '@/lib/labels';
import { uid } from '@/lib/format';
import type { Vehicle, VehicleType } from '@/types';

const empty = (customerId: string, groupId: string): Vehicle => ({
  id: '', customerId, groupId, registration: '', name: '', type: 'car', make: '', model: '', year: new Date().getFullYear(), vin: '', color: 'Bela', fuelType: 'Dizel',
  tankCapacity: 50, normative: 6, odometer: 0, defaultDriverId: null, status: 'active', gpsDeviceId: null, speedLimit: 130, engine: '', power: 0, seats: 5, maxLoadKg: 500,
  registrationExpiry: new Date(Date.now() + 300 * 86400000).toISOString(), notes: '', immobilizer: false, immobilizerActive: false,
});

export function VehicleFormModal({ open, onClose, vehicle, defaultGroupId, onSaved }: { open: boolean; onClose: () => void; vehicle?: Vehicle | null; defaultGroupId?: string; onSaved?: (v: Vehicle) => void }) {
  const scope = useScope();
  const all = useDb((s) => s.db.vehicles);
  const allGroups = useDb((s) => s.db.groups);
  const allCustomers = useDb((s) => s.db.customers);
  const upsert = useDb((s) => s.upsert);
  const [f, setF] = useState<Vehicle>(() => vehicle ?? empty(scope.customers[0]?.id ?? '', defaultGroupId ?? scope.groups[0]?.id ?? ''));
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      const g = scope.groups.find((x) => x.id === defaultGroupId) ?? scope.groups[0];
      setF(vehicle ?? empty(g?.customerId ?? '', g?.id ?? ''));
      setTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, vehicle?.id]);
  const set = <K extends keyof Vehicle>(k: K, v: Vehicle[K]) => setF((s) => ({ ...s, [k]: v }));
  const regTaken = all.some((v) => v.registration.toUpperCase() === f.registration.trim().toUpperCase() && v.id !== f.id);
  const errors = {
    registration: !f.registration.trim() ? 'Registracija je obavezna' : regTaken ? 'Vozilo sa ovom registracijom već postoji' : null,
    make: !f.make.trim() ? 'Obavezno polje' : null,
    model: !f.model.trim() ? 'Obavezno polje' : null,
    vin: f.vin && f.vin.length !== 17 ? 'VIN mora imati 17 karaktera' : null,
    groupId: !f.groupId ? 'Izaberite grupu' : null,
    normative: f.normative <= 0 ? 'Normativ mora biti veći od 0' : null,
  };
  const valid = !Object.values(errors).some(Boolean);
  const groups = scope.groups;
  const isSuper = scope.user?.role === 'superadmin';
  const custName = (id: string) => allCustomers.find((c) => c.id === id)?.name ?? '';
  const homeCustomer = groups.find((x) => x.id === f.groupId)?.customerId ?? f.customerId;
  const shareOptions = (isSuper ? allGroups : groups)
    .filter((g) => g.id !== f.groupId)
    .map((g) => ({ value: g.id, label: g.customerId === homeCustomer ? g.name : `${g.name} · ${custName(g.customerId)}`, hint: g.customerId === homeCustomer ? undefined : 'druga kompanija' }))
    .sort((a, b) => Number(!!a.hint) - Number(!!b.hint) || a.label.localeCompare(b.label));
  const drivers = scope.employees.filter((e) => e.customerId === f.customerId);
  const save = () => {
    setTouched(true);
    if (!valid) return;
    const g = groups.find((x) => x.id === f.groupId)!;
    const shared = (f.sharedGroupIds ?? []).filter((x) => x !== f.groupId && allGroups.some((gr) => gr.id === x));
    const { sharedGroupIds: _s, ...base } = f;
    void _s;
    const v: Vehicle = { ...base, ...(shared.length ? { sharedGroupIds: shared } : {}), id: f.id || uid('v'), customerId: g.customerId, registration: f.registration.trim().toUpperCase(), name: `${f.make} ${f.model}`.trim() };
    if (upsert('vehicles', v, 'vehicles.edit', vehicle ? `Izmenjeni podaci vozila ${v.registration}` : `Kreirano vozilo ${v.registration}`)) {
      toast.success(vehicle ? 'Vozilo je ažurirano' : 'Vozilo je kreirano', `${v.registration} · ${g.name}`);
      onSaved?.(v);
      onClose();
    }
  };
  const err = (k: keyof typeof errors) => (touched ? errors[k] : null);
  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={Car}
      size="lg"
      title={vehicle ? `Izmena vozila ${vehicle.registration}` : 'Novo vozilo'}
      subtitle="Osnovni podaci, tehničke specifikacije i normativ potrošnje"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Otkaži</Button>
          <Button variant="primary" onClick={save}>{vehicle ? 'Sačuvaj izmene' : 'Kreiraj vozilo'}</Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Field label="Registracija" required error={err('registration')}><Input value={f.registration} onChange={(e) => set('registration', e.target.value)} placeholder="BT-123-AB" invalid={!!err('registration')} /></Field>
        <Field label="Proizvođač" required error={err('make')}><Input value={f.make} onChange={(e) => set('make', e.target.value)} placeholder="Škoda" /></Field>
        <Field label="Model" required error={err('model')}><Input value={f.model} onChange={(e) => set('model', e.target.value)} placeholder="Octavia" /></Field>
        <Field label="Tip vozila">
          <Select value={f.type} onChange={(e) => set('type', e.target.value as VehicleType)}>
            {(Object.keys(VEHICLE_TYPE_LABELS) as VehicleType[]).map((t) => <option key={t} value={t}>{VEHICLE_TYPE_LABELS[t]}</option>)}
          </Select>
        </Field>
        <Field label="Grupa" required error={err('groupId')}>
          <Select value={f.groupId} onChange={(e) => set('groupId', e.target.value)}>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}{scope.customers.length > 1 ? ` (${scope.customers.find((c) => c.id === g.customerId)?.name})` : ''}</option>)}
          </Select>
        </Field>
        <Field
          label="Prikazuje se i u grupama"
          hint={isSuper ? 'Dodatne grupe – i drugih kompanija (npr. lizing: vozilo vide i lizing kuća i korisnik). Vlasnik ostaje kompanija glavne grupe.' : 'Vozilo se pored glavne grupe prikazuje i u ovim grupama.'}
          className="col-span-2 md:col-span-3"
        >
          <MultiSelect options={shareOptions} value={(f.sharedGroupIds ?? []).filter((x) => shareOptions.some((o) => o.value === x))} onChange={(v) => set('sharedGroupIds', [...v, ...(f.sharedGroupIds ?? []).filter((x) => !shareOptions.some((o) => o.value === x))])} placeholder="Samo glavna grupa – dodajte još grupa…" />
        </Field>
        <Field label="Godište"><Input type="number" value={f.year} onChange={(e) => set('year', Number(e.target.value))} /></Field>
        <Field label="VIN (broj šasije)" error={err('vin')} className="col-span-2"><Input value={f.vin} onChange={(e) => set('vin', e.target.value.toUpperCase().slice(0, 17))} className="font-mono" /></Field>
        <Field label="Boja"><Input value={f.color} onChange={(e) => set('color', e.target.value)} /></Field>
        <Field label="Gorivo"><Select value={f.fuelType} onChange={(e) => set('fuelType', e.target.value)}>{['Dizel', 'Benzin', 'Hibrid', 'TNG', 'Električno'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Zapremina rezervoara (L)"><Input type="number" value={f.tankCapacity} onChange={(e) => set('tankCapacity', Number(e.target.value))} /></Field>
        <Field label="Normativ (L/100 km)" error={err('normative')}><Input type="number" step="0.1" value={f.normative} onChange={(e) => set('normative', Number(e.target.value))} /></Field>
        <Field label="Kilometraža (km)"><Input type="number" value={f.odometer} onChange={(e) => set('odometer', Number(e.target.value))} /></Field>
        <Field label="Ograničenje brzine (km/h)"><Input type="number" value={f.speedLimit} onChange={(e) => set('speedLimit', Number(e.target.value))} /></Field>
        <Field label="Motor"><Input value={f.engine} onChange={(e) => set('engine', e.target.value)} /></Field>
        <Field label="Snaga (kW)"><Input type="number" value={f.power} onChange={(e) => set('power', Number(e.target.value))} /></Field>
        <Field label="Podrazumevani vozač">
          <Select value={f.defaultDriverId ?? ''} onChange={(e) => set('defaultDriverId', e.target.value || null)}>
            <option value="">— bez vozača —</option>
            {drivers.map((d) => <option key={d.id} value={d.id}>{d.firstName} {d.lastName}</option>)}
          </Select>
        </Field>
        <Field label="Registracija važi do"><Input type="date" value={f.registrationExpiry.slice(0, 10)} onChange={(e) => e.target.value && set('registrationExpiry', new Date(e.target.value).toISOString())} /></Field>
        <Field label="Status">
          <Select value={f.status} onChange={(e) => set('status', e.target.value as Vehicle['status'])}><option value="active">Aktivno</option><option value="inactive">Neaktivno (van upotrebe)</option></Select>
        </Field>
        <Field label="Imobilizator (DOUT1)" className="col-span-2 md:col-span-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
            <Switch checked={!!f.immobilizer} onChange={(on) => setF((s) => ({ ...s, immobilizer: on, ...(on ? {} : { immobilizerActive: false, immobilizerPending: false }) }))} label="Imobilizator ugrađen" />
            <span className="text-xs text-tertiary">
              {f.immobilizerActive ? 'Vozilo je trenutno blokirano. ' : f.immobilizerPending ? 'Blokada je na čekanju. ' : ''}
              Blokada i odblokiranje se rade dugmetom „Blokiraj vozilo” na stranici vozila ili na mapi.
            </span>
          </div>
        </Field>
        <Field label="Napomena" className="col-span-2 md:col-span-3"><Textarea value={f.notes} onChange={(e) => set('notes', e.target.value)} rows={2} /></Field>
      </div>
    </Modal>
  );
}
