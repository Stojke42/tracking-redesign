import { inGroup } from '@/lib/scope';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BellRing, Copy, History, Mail, MessageSquare, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { Badge, Button, Card, DataTable, EmptyState, Field, Input, Modal, MultiSelect, PageHeader, Segmented, Select, Switch, Tabs, cn, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { confirmDialog, toast } from '@/store/toast';
import { ALERT_CATEGORY_META, SEVERITY_LABELS, SEVERITY_TONE } from '@/lib/labels';
import { fmtDateTime, uid } from '@/lib/format';
import type { AlertCategory, AlertRule, NotificationRecord, Severity } from '@/types';

export function AlertsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as 'rules' | 'history') ?? 'rules';
  const scope = useScope();
  const rules = useDb((s) => s.db.alerts).filter((a) => scope.customerIds.has(a.customerId));
  const notifications = useDb((s) => s.db.notifications);
  const history = notifications.filter((n) => scope.customerIds.has(n.customerId) && (!n.vehicleId || scope.vehicleIds.has(n.vehicleId)));
  return (
    <PageContainer>
      <PageHeader icon={BellRing} title="Alarmiranja" subtitle="Pravila automatskih alarma i istorija poslatih obaveštenja (email / SMS)" />
      <Tabs
        className="mb-5"
        value={tab}
        onChange={(t) => setParams({ tab: t })}
        tabs={[
          { id: 'rules', label: 'Pravila alarma', icon: BellRing, count: rules.length },
          { id: 'history', label: 'Istorija alarma', icon: History, count: history.length },
        ]}
      />
      {tab === 'rules' ? <RulesView rules={rules} /> : <HistoryView rows={history} />}
    </PageContainer>
  );
}

function RulesView({ rules }: { rules: AlertRule[] }) {
  const scope = useScope();
  const lk = useLookups();
  const upsert = useDb((s) => s.upsert);
  const remove = useDb((s) => s.remove);
  const addNotifications = useDb((s) => s.addNotifications);
  const [edit, setEdit] = useState<AlertRule | null | 'new'>(null);
  const canManage = scope.can('alerts.manage');
  const test = (r: AlertRule) => {
    const v = scope.vehicles.find((x) => r.vehicleIds.includes(x.id) || r.groupIds.some((g) => inGroup(x, g))) ?? scope.vehicles[0];
    addNotifications(
      r.channels.map((channel) => ({
        customerId: r.customerId, timestamp: new Date().toISOString(), type: 'alert' as const, category: r.category, ruleId: r.id, vehicleId: v?.id ?? null, severity: r.severity,
        title: `[TEST] ${r.name}${v ? ` – ${v.registration}` : ''}`, message: `Probno obaveštenje za pravilo „${r.name}”. ${describe(r)}`, channel,
        recipients: r.recipients.filter((x) => (channel === 'sms' ? x.startsWith('+') : x.includes('@'))), status: 'delivered' as const, read: false,
      })),
    );
    toast.success('Probno obaveštenje poslato', `${r.channels.map((c) => c.toUpperCase()).join(' + ')} → ${r.recipients.join(', ')}`);
  };
  if (!rules.length) return <EmptyState icon={BellRing} title="Nema definisanih alarma" action={canManage && <Button variant="primary" icon={Plus} onClick={() => setEdit('new')}>Novo pravilo</Button>} />;
  return (
    <>
      {canManage && <div className="mb-4 flex justify-end"><Button variant="primary" icon={Plus} onClick={() => setEdit('new')}>Novo pravilo alarma</Button></div>}
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {rules.map((r) => {
          const m = ALERT_CATEGORY_META[r.category];
          return (
            <Card key={r.id} className={cn('flex flex-col transition', !r.enabled && 'opacity-60')}>
              <div className="flex items-start gap-3">
                <div className={cn('flex h-10 w-10 items-center justify-center rounded-xl', r.severity === 'high' ? 'bg-red-50 text-red-600 dark:bg-red-500/10' : r.severity === 'medium' ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/10' : 'bg-slate-100 text-slate-500 dark:bg-slate-800')}>
                  <m.icon size={19} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-primary">{r.name}</div>
                  <div className="text-xs text-slate-500">{m.label}</div>
                </div>
                <Switch checked={r.enabled} disabled={!canManage} onChange={(v) => upsert('alerts', { ...r, enabled: v }, 'alerts.manage', `Alarm „${r.name}” ${v ? 'uključen' : 'isključen'}`) && toast.success(v ? 'Alarm uključen' : 'Alarm isključen', r.name)} />
              </div>
              <p className="mt-3 text-sm text-tertiary">{describe(r)}</p>
              <div className="mt-3 flex flex-wrap gap-1">
                <Badge tone={SEVERITY_TONE[r.severity]}>{SEVERITY_LABELS[r.severity]}</Badge>
                {r.channels.map((c) => <Badge key={c} tone="blue" icon={c === 'email' ? Mail : MessageSquare}>{c.toUpperCase()}</Badge>)}
                {r.groupIds.map((g) => <Badge key={g}>{lk.groups.get(g)?.name}</Badge>)}
                {r.vehicleIds.slice(0, 3).map((v) => <Badge key={v}>{lk.reg(v)}</Badge>)}
                {r.vehicleIds.length > 3 && <Badge>+{r.vehicleIds.length - 3}</Badge>}
              </div>
              <div className="mt-2 truncate text-xs text-slate-400">Primaoci: {r.recipients.join(', ')}</div>
              <div className="mt-auto flex gap-1.5 pt-4">
                <Button size="xs" variant="outline" icon={Send} onClick={() => test(r)}>Testiraj</Button>
                {canManage && <Button size="xs" variant="ghost" icon={Pencil} onClick={() => setEdit(r)}>Izmeni</Button>}
                {canManage && <Button size="xs" variant="ghost" icon={Copy} onClick={() => upsert('alerts', { ...r, id: uid('a'), name: `${r.name} (kopija)`, enabled: false }, 'alerts.manage') && toast.success('Pravilo kopirano')}>Kopiraj</Button>}
                {canManage && <Button size="xs" variant="ghost" icon={Trash2} className="ml-auto text-red-600" onClick={async () => { if (await confirmDialog({ title: `Obrisati alarm „${r.name}”?`, confirmLabel: 'Obriši' })) remove('alerts', r.id, 'alerts.manage', `Obrisan alarm „${r.name}”`) && toast.success('Alarm obrisan'); }} />}
              </div>
            </Card>
          );
        })}
      </div>
      <AlertRuleBuilder open={edit !== null} rule={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />
    </>
  );
}

export function describe(r: AlertRule) {
  switch (r.category) {
    case 'speeding':
      return r.thresholdMode === 'percent' ? `Alarm kada brzina pređe ograničenje za više od ${r.threshold}% duže od ${r.duration} s.` : `Alarm kada brzina pređe ${r.threshold} km/h duže od ${r.duration} s.`;
    case 'rpm':
      return `Alarm kada je broj obrtaja van opsega ${r.min ?? 0}–${r.max ?? '∞'} RPM duže od ${r.duration} s.`;
    case 'fuel':
      return `Alarm pri promeni nivoa goriva većoj od ${r.threshold} L.`;
    case 'geofence_entry':
      return `Alarm pri ulasku vozila u izabranu specijalnu lokaciju${r.outsideWorkHoursOnly ? ' – samo van radnog vremena vozača' : ''}.`;
    case 'geofence_exit':
      return `Alarm pri izlasku vozila iz izabrane specijalne lokacije${r.outsideWorkHoursOnly ? ' – samo van radnog vremena vozača' : ''}.`;
    case 'inactivity':
      return `Alarm kada vozilo nije pokrenuto duže od ${r.threshold} h.`;
    case 'device_offline':
      return `Alarm kada GPS uređaj ne pošalje podatke duže od ${r.threshold} min.`;
    case 'maintenance':
      return `Obaveštenje ${r.threshold} dana pre roka servisa ili pregleda.`;
    case 'insurance_expiration':
      return `Obaveštenje ${r.threshold} dana pre isteka polise osiguranja.`;
    case 'equipment_expiration':
      return `Obaveštenje ${r.threshold} dana pre isteka opreme (prva pomoć, PP aparat, TAG).`;
  }
}

function AlertRuleBuilder({ open, rule, onClose }: { open: boolean; rule: AlertRule | null; onClose: () => void }) {
  const scope = useScope();
  const upsert = useDb((s) => s.upsert);
  const blank = (): AlertRule => ({ id: '', customerId: scope.customers[0]?.id ?? '', name: '', category: 'speeding', enabled: true, vehicleIds: [], groupIds: [], thresholdMode: 'absolute', threshold: 130, min: null, max: null, duration: 10, severity: 'medium', channels: ['email'], recipients: [], geofenceId: null, createdAt: new Date().toISOString() });
  const [f, setF] = useState<AlertRule>(rule ?? blank());
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setF(rule ?? blank());
      setTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, rule?.id]);
  const set = <K extends keyof AlertRule>(k: K, v: AlertRule[K]) => setF((s) => ({ ...s, [k]: v }));
  const setCategory = (c: AlertCategory) => {
    const defaults: Partial<AlertRule> = { speeding: { threshold: 130, thresholdMode: 'absolute' as const, duration: 10 }, rpm: { min: 600, max: 3500, duration: 30, threshold: null }, fuel: { threshold: 15 }, geofence_entry: { threshold: null }, geofence_exit: { threshold: null }, inactivity: { threshold: 48 }, device_offline: { threshold: 60 }, maintenance: { threshold: 7 }, insurance_expiration: { threshold: 14 }, equipment_expiration: { threshold: 30 } }[c];
    setF((s) => ({ ...s, category: c, ...defaults }));
  };
  const needsGeofence = f.category === 'geofence_entry' || f.category === 'geofence_exit';
  const errors = {
    name: !f.name.trim() ? 'Unesite naziv' : null,
    scope: !f.vehicleIds.length && !f.groupIds.length ? 'Izaberite vozila ili grupe' : null,
    channels: !f.channels.length ? 'Izaberite bar jedan kanal' : null,
    recipients: !f.recipients.length ? 'Unesite primaoce' : f.channels.includes('sms') && !f.recipients.some((r) => r.startsWith('+')) ? 'Za SMS unesite broj telefona (+381…)' : null,
    geofence: needsGeofence && !f.geofenceId ? 'Izaberite lokaciju' : null,
    threshold: f.category === 'rpm' ? (f.max !== null && f.min !== null && f.max <= f.min ? 'Maksimum mora biti veći od minimuma' : null) : !needsGeofence && (f.threshold === null || f.threshold <= 0) ? 'Unesite pozitivnu vrednost' : null,
  };
  const save = () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    const r = { ...f, id: f.id || uid('a') };
    if (upsert('alerts', r, 'alerts.manage', `${rule ? 'Izmenjen' : 'Kreiran'} alarm „${r.name}”`)) {
      toast.success(rule ? 'Pravilo ažurirano' : 'Pravilo kreirano', r.name);
      onClose();
    }
  };
  const err = (k: keyof typeof errors) => (touched ? errors[k] : null);
  const recipientsOptions = Array.from(new Set([...scope.employees.map((e) => e.email), ...scope.employees.map((e) => e.phone), ...scope.customers.map((c) => c.email)])).map((x) => ({ value: x, label: x }));
  return (
    <Modal open={open} onClose={onClose} icon={BellRing} size="xl" title={rule ? 'Izmena pravila alarma' : 'Novo pravilo alarma'} footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" onClick={save}>Sačuvaj pravilo</Button></>}>
      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        <div>
          <div className="mb-2 text-xs font-medium text-tertiary">Kategorija alarma</div>
          <div className="space-y-1">
            {(Object.keys(ALERT_CATEGORY_META) as AlertCategory[]).map((c) => {
              const m = ALERT_CATEGORY_META[c];
              return (
                <button key={c} onClick={() => setCategory(c)} className={cn('flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition', f.category === c ? 'bg-brand-50 ring-1 ring-brand-300 dark:bg-brand-500/10 dark:ring-brand-500/40' : 'hover:bg-primary_hover')}>
                  <m.icon size={16} className={f.category === c ? 'text-brand-600' : 'text-slate-400'} />
                  <div className="min-w-0"><div className="text-sm font-medium">{m.label}</div><div className="truncate text-xs text-slate-400">{m.description}</div></div>
                </button>
              );
            })}
          </div>
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Naziv alarma" required error={err('name')} className="col-span-2"><Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="npr. Prekoračenje brzine u gradu" /></Field>
            <Field label="Ozbiljnost"><Select value={f.severity} onChange={(e) => set('severity', e.target.value as Severity)}>{(['low', 'medium', 'high'] as Severity[]).map((s) => <option key={s} value={s}>{SEVERITY_LABELS[s]}</option>)}</Select></Field>
            <Field label="Status"><div className="flex h-9 items-center"><Switch checked={f.enabled} onChange={(v) => set('enabled', v)} label={f.enabled ? 'Uključen' : 'Isključen'} /></div></Field>
          </div>
          <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
            <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Uslov – {ALERT_CATEGORY_META[f.category].label}</div>
            {f.category === 'speeding' && (
              <div className="grid grid-cols-3 gap-3">
                <Field label="Način" className="col-span-3"><Segmented value={f.thresholdMode} onChange={(v) => setF({ ...f, thresholdMode: v, threshold: v === 'percent' ? 20 : 130 })} options={[{ id: 'absolute', label: 'Apsolutna brzina' }, { id: 'percent', label: '% iznad ograničenja' }]} /></Field>
                <Field label={f.thresholdMode === 'percent' ? 'Prekoračenje (%)' : 'Maks. brzina (km/h)'} error={err('threshold')}><Input type="number" value={f.threshold ?? ''} onChange={(e) => set('threshold', Number(e.target.value))} /></Field>
                <Field label="Trajanje (s)"><Input type="number" value={f.duration} onChange={(e) => set('duration', Number(e.target.value))} /></Field>
              </div>
            )}
            {f.category === 'rpm' && (
              <div className="grid grid-cols-3 gap-3">
                <Field label="Minimalni RPM"><Input type="number" value={f.min ?? ''} onChange={(e) => set('min', e.target.value ? Number(e.target.value) : null)} /></Field>
                <Field label="Maksimalni RPM" error={err('threshold')}><Input type="number" value={f.max ?? ''} onChange={(e) => set('max', e.target.value ? Number(e.target.value) : null)} /></Field>
                <Field label="Trajanje van opsega (s)"><Input type="number" value={f.duration} onChange={(e) => set('duration', Number(e.target.value))} /></Field>
              </div>
            )}
            {needsGeofence && (
              <>
                <Field label="Specijalna lokacija" error={err('geofence')}><Select value={f.geofenceId ?? ''} onChange={(e) => set('geofenceId', e.target.value || null)}><option value="">— izaberite —</option>{scope.geofences.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select></Field>
                <div className="flex items-start gap-3 rounded-lg p-3 ring-1 ring-secondary ring-inset">
                  <Switch checked={!!f.outsideWorkHoursOnly} onChange={(v: boolean) => set('outsideWorkHoursOnly', v)} />
                  <span className="text-sm"><span className="font-medium text-primary">Samo van radnog vremena vozača</span><span className="block text-xs text-tertiary">Alarm se šalje samo kada je vozač vozila van svog radnog vremena (podešava se kod zaposlenog).</span></span>
                </div>
              </>
            )}
            {['fuel', 'inactivity', 'device_offline', 'maintenance', 'insurance_expiration', 'equipment_expiration'].includes(f.category) && (
              <div className="grid grid-cols-2 gap-3">
                <Field label={{ fuel: 'Promena veća od (L)', inactivity: 'Neaktivnost duža od (h)', device_offline: 'Bez komunikacije duže od (min)', maintenance: 'Dana pre roka', insurance_expiration: 'Dana pre isteka', equipment_expiration: 'Dana pre isteka' }[f.category as 'fuel']} error={err('threshold')}>
                  <Input type="number" value={f.threshold ?? ''} onChange={(e) => set('threshold', Number(e.target.value))} />
                </Field>
              </div>
            )}
            <p className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{describe(f)}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Grupe vozila" error={err('scope')}><MultiSelect options={scope.groups.map((g) => ({ value: g.id, label: g.name }))} value={f.groupIds} onChange={(v) => set('groupIds', v)} /></Field>
            <Field label="Pojedinačna vozila"><MultiSelect options={scope.vehicles.map((v) => ({ value: v.id, label: v.registration }))} value={f.vehicleIds} onChange={(v) => set('vehicleIds', v)} /></Field>
          </div>
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <Field label="Kanal" error={err('channels')}>
              <div className="flex h-9 items-center gap-3">
                {(['email', 'sms'] as const).map((c) => (
                  <label key={c} className="flex items-center gap-1.5 text-sm">
                    <input type="checkbox" className="accent-brand-600" checked={f.channels.includes(c)} onChange={(e) => set('channels', e.target.checked ? [...f.channels, c] : f.channels.filter((x) => x !== c))} />
                    {c === 'email' ? 'Email' : 'SMS'}
                  </label>
                ))}
              </div>
            </Field>
            <Field label="Primaoci" error={err('recipients')} hint="Email adrese i/ili brojevi telefona; Enter dodaje novu vrednost"><MultiSelect allowCustom options={recipientsOptions} value={f.recipients} onChange={(v) => set('recipients', v)} /></Field>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function HistoryView({ rows }: { rows: NotificationRecord[] }) {
  const lk = useLookups();
  const markRead = useDb((s) => s.markRead);
  const [type, setType] = useState('');
  const [channel, setChannel] = useState('');
  const data = rows.filter((n) => (!type || n.type === type) && (!channel || n.channel === channel));
  const cols: Column<NotificationRecord>[] = [
    { key: 't', header: 'Vreme', render: (n) => fmtDateTime(n.timestamp), sortValue: (n) => n.timestamp },
    { key: 'v', header: 'Vozilo', render: (n) => (n.vehicleId ? <b className="font-semibold">{lk.reg(n.vehicleId)}</b> : '—'), sortValue: (n) => lk.reg(n.vehicleId) },
    { key: 'title', header: 'Tip alarma', render: (n) => <div className="max-w-[320px]"><div className={cn('truncate', !n.read && 'font-semibold')}>{n.title}</div><div className="truncate text-xs text-slate-400">{n.message}</div></div>, sortValue: (n) => n.category },
    { key: 'sev', header: 'Ozbiljnost', render: (n) => <Badge tone={SEVERITY_TONE[n.severity]}>{SEVERITY_LABELS[n.severity]}</Badge>, sortValue: (n) => n.severity },
    { key: 'st', header: 'Status', render: (n) => <Badge tone={n.status === 'delivered' ? 'green' : n.status === 'failed' ? 'red' : 'amber'} dot>{n.status === 'delivered' ? 'Isporučeno' : n.status === 'failed' ? 'Neuspešno' : 'Na čekanju'}</Badge>, sortValue: (n) => n.status },
    { key: 'rec', header: 'Primaoci', render: (n) => <span className="block max-w-[200px] truncate text-xs">{n.recipients.join(', ') || '—'}</span>, hideOnMobile: true },
    { key: 'ch', header: 'Kanal', render: (n) => <Badge tone="blue" icon={n.channel === 'sms' ? MessageSquare : Mail}>{n.channel.toUpperCase()}</Badge>, sortValue: (n) => n.channel },
  ];
  return (
    <DataTable
      rows={data}
      columns={cols}
      rowKey={(n) => n.id}
      onRowClick={(n) => markRead([n.id])}
      searchText={(n) => `${n.title} ${n.message} ${lk.reg(n.vehicleId)}`}
      initialSort={{ key: 't', dir: 'desc' }}
      dense
      toolbar={
        <>
          <Select inputSize="sm" value={type} onChange={(e) => setType(e.target.value)} className="w-40!"><option value="">Svi tipovi</option><option value="alert">Alarmi</option><option value="report">Izveštaji</option><option value="maintenance">Održavanje</option></Select>
          <Select inputSize="sm" value={channel} onChange={(e) => setChannel(e.target.value)} className="w-32!"><option value="">Svi kanali</option><option value="email">Email</option><option value="sms">SMS</option></Select>
        </>
      }
    />
  );
}
