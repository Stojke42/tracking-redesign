import { useEffect, useState } from 'react';
import { Wrench } from 'lucide-react';
import { addMonths, format } from 'date-fns';
import { Button, Field, Input, Modal, MultiSelect, Select, Switch, Textarea } from '@/components/ui';
import { useDb } from '@/store/db';
import { useScope } from '@/hooks/useScope';
import { toast } from '@/store/toast';
import { MAINTENANCE_CATEGORY_LABELS, PRIORITY_LABELS, RECURRENCE_LABELS } from '@/lib/labels';
import { uid } from '@/lib/format';
import type { MaintenanceCategory, MaintenanceTask } from '@/types';

export function nextOccurrence(t: MaintenanceTask): MaintenanceTask | null {
  if (t.recurrence === 'none') return null;
  const d = new Date(t.dueDate);
  const months = t.recurrence === 'monthly' ? 1 : t.recurrence === 'quarterly' ? 3 : t.recurrence === 'yearly' ? 12 : 6;
  return {
    ...t,
    id: uid('m'),
    status: 'open',
    completedAt: null,
    dueDate: addMonths(d, months).toISOString(),
    dueMileage: t.recurrence === 'mileage' && t.dueMileage ? t.dueMileage + 15000 : t.dueMileage,
    createdAt: new Date().toISOString(),
  };
}

export function MaintenanceTaskModal({ open, onClose, task, defaultVehicleId, defaultDate }: { open: boolean; onClose: () => void; task?: MaintenanceTask | null; defaultVehicleId?: string; defaultDate?: Date }) {
  const scope = useScope();
  const upsert = useDb((s) => s.upsert);
  const blank = (): MaintenanceTask => {
    const v = scope.vehicles.find((x) => x.id === defaultVehicleId) ?? scope.vehicles[0];
    return {
      id: '', vehicleId: v?.id ?? '', customerId: v?.customerId ?? '', category: 'service', title: '', description: '', dueDate: (defaultDate ?? new Date(Date.now() + 7 * 86400000)).toISOString(),
      dueMileage: null, assigneeId: scope.employee?.id ?? null, priority: 'medium', status: 'open', recurrence: 'none', completedAt: null,
      notify: { email: true, daysBefore: 7, recipients: scope.customers[0] ? [scope.customers[0].email] : [] }, createdAt: new Date().toISOString(),
    };
  };
  const [f, setF] = useState<MaintenanceTask>(task ?? blank());
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setF(task ?? blank());
      setTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id, defaultVehicleId, defaultDate?.getTime()]);
  const set = <K extends keyof MaintenanceTask>(k: K, v: MaintenanceTask[K]) => setF((s) => ({ ...s, [k]: v }));
  const vehicle = scope.vehicles.find((v) => v.id === f.vehicleId);
  const errors = { title: !f.title.trim() ? 'Unesite naziv zadatka' : null, vehicleId: !f.vehicleId ? 'Izaberite vozilo' : null, recipients: f.notify.email && !f.notify.recipients.length ? 'Unesite bar jednog primaoca' : null };
  const save = () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    const t: MaintenanceTask = { ...f, id: f.id || uid('m'), customerId: vehicle!.customerId, description: f.description || `${f.title} za vozilo ${vehicle!.registration}.` };
    if (upsert('maintenance', t, 'maintenance.manage', `${task ? 'Izmenjen' : 'Kreiran'} zadatak održavanja „${t.title}” za ${vehicle!.registration}`)) {
      toast.success(task ? 'Zadatak je ažuriran' : 'Zadatak je kreiran', `${t.title} · rok ${format(new Date(t.dueDate), 'dd.MM.yyyy')}${t.notify.email ? ` · email ${t.notify.daysBefore} dana ranije` : ''}`);
      onClose();
    }
  };
  const emails = Array.from(new Set([...scope.employees.map((e) => e.email), ...scope.customers.map((c) => c.email)]));
  return (
    <Modal open={open} onClose={onClose} icon={Wrench} size="lg" title={task ? 'Izmena zadatka' : 'Novi zadatak održavanja'} subtitle="Servis, pregled, rok važenja ili drugi periodični zadatak" footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" onClick={save}>Sačuvaj zadatak</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Naziv zadatka" required error={touched ? errors.title : null} className="col-span-2"><Input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="npr. Veliki servis" /></Field>
        <Field label="Vozilo" required error={touched ? errors.vehicleId : null}>
          <Select value={f.vehicleId} onChange={(e) => set('vehicleId', e.target.value)}>
            {scope.vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration} – {v.name}</option>)}
          </Select>
        </Field>
        <Field label="Kategorija">
          <Select value={f.category} onChange={(e) => set('category', e.target.value as MaintenanceCategory)}>
            {(Object.keys(MAINTENANCE_CATEGORY_LABELS) as MaintenanceCategory[]).map((c) => <option key={c} value={c}>{MAINTENANCE_CATEGORY_LABELS[c]}</option>)}
          </Select>
        </Field>
        <Field label="Rok (datum)" required><Input type="date" value={f.dueDate.slice(0, 10)} onChange={(e) => e.target.value && set('dueDate', new Date(`${e.target.value}T09:00:00`).toISOString())} /></Field>
        <Field label="Rok (kilometraža)" hint={vehicle ? `Trenutno: ${vehicle.odometer.toLocaleString('de-DE')} km` : undefined}><Input type="number" value={f.dueMileage ?? ''} onChange={(e) => set('dueMileage', e.target.value ? Number(e.target.value) : null)} placeholder="opciono" /></Field>
        <Field label="Odgovorna osoba">
          <Select value={f.assigneeId ?? ''} onChange={(e) => set('assigneeId', e.target.value || null)}>
            <option value="">— nije dodeljeno —</option>
            {scope.employees.map((e) => <option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>)}
          </Select>
        </Field>
        <Field label="Prioritet">
          <Select value={f.priority} onChange={(e) => set('priority', e.target.value as MaintenanceTask['priority'])}>{(['low', 'medium', 'high'] as const).map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}</Select>
        </Field>
        <Field label="Ponavljanje">
          <Select value={f.recurrence} onChange={(e) => set('recurrence', e.target.value as MaintenanceTask['recurrence'])}>{(Object.keys(RECURRENCE_LABELS) as MaintenanceTask['recurrence'][]).map((r) => <option key={r} value={r}>{RECURRENCE_LABELS[r]}</option>)}</Select>
        </Field>
        <Field label="Status">
          <Select value={f.status} onChange={(e) => set('status', e.target.value as MaintenanceTask['status'])}><option value="open">Otvoren</option><option value="in_progress">U toku</option><option value="completed">Završen</option></Select>
        </Field>
        <Field label="Opis" className="col-span-2"><Textarea rows={2} value={f.description} onChange={(e) => set('description', e.target.value)} /></Field>
        <div className="col-span-2 rounded-xl border border-slate-200/80 p-3.5 dark:border-slate-800">
          <Switch checked={f.notify.email} onChange={(v) => set('notify', { ...f.notify, email: v })} label={<span className="font-medium">Email obaveštenje pre roka</span>} />
          {f.notify.email && (
            <div className="mt-3 grid grid-cols-[140px_1fr] gap-3">
              <Field label="Dana pre roka"><Select value={f.notify.daysBefore} onChange={(e) => set('notify', { ...f.notify, daysBefore: Number(e.target.value) })}>{[1, 3, 7, 14, 30].map((d) => <option key={d} value={d}>{d}</option>)}</Select></Field>
              <Field label="Primaoci" error={touched ? errors.recipients : null}><MultiSelect allowCustom options={emails.map((e) => ({ value: e, label: e }))} value={f.notify.recipients} onChange={(v) => set('notify', { ...f.notify, recipients: v })} placeholder="email adrese…" /></Field>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
