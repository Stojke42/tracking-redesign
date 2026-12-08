import { inGroup } from '@/lib/scope';
import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarClock, Eye, FileSpreadsheet, FileText, FileType2, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { endOfDay, startOfDay, startOfMonth, subDays } from 'date-fns';
import { Badge, Button, Card, Checkbox, DataTable, EmptyState, Field, Input, Modal, MultiSelect, PageHeader, Segmented, Select, Switch, cn, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useAllEnrichedRoutes, useLookups, useScope } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { confirmDialog, toast } from '@/store/toast';
import { EVENTS, FUEL_EVENTS } from '@/lib/seed';
import { currentChecks } from '@/hooks/useChecks';
import { EVENT_META, MAINTENANCE_CATEGORY_LABELS, PRIORITY_LABELS, ROUTE_TYPE_LABELS, SEVERITY_LABELS, TASK_STATUS_LABELS } from '@/lib/labels';
import { fmtDate, fmtDateTime, fmtDuration, fmtNum, fmtSigned, uid } from '@/lib/format';
import { exportRows, type ExportColumn } from '@/lib/export';
import { nextRunOf } from '@/hooks/useBackground';
import { cronError, DEFAULT_CRON } from '@/lib/cron';
import type { ReportDataset, ReportTemplate } from '@/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
interface ColDef {
  key: string;
  label: string;
}

const DATASETS: Record<ReportDataset, { label: string; description: string; columns: ColDef[] }> = {
  routes: {
    label: 'Vožnje i kretanje',
    description: 'Rute, distanca, vreme vožnje, brzina, gorivo i normativ',
    columns: [
      { key: 'vehicle', label: 'Vozilo' }, { key: 'driver', label: 'Vozač' }, { key: 'start', label: 'Polazak' }, { key: 'startAddress', label: 'Početna lokacija' }, { key: 'end', label: 'Dolazak' },
      { key: 'endAddress', label: 'Odredište' }, { key: 'durationMin', label: 'Vreme vožnje' }, { key: 'distanceKm', label: 'Distanca (km)' }, { key: 'maxSpeed', label: 'Maks. brzina' },
      { key: 'avgSpeed', label: 'Prosečna brzina' }, { key: 'fuelUsed', label: 'Gorivo (L)' }, { key: 'avgConsumption', label: 'Potrošnja (L/100)' }, { key: 'normative', label: 'Normativ' },
      { key: 'difference', label: 'Razlika' }, { key: 'type', label: 'Tip vožnje' }, { key: 'eventCount', label: 'Događaji' }, { key: 'startGeofence', label: 'Geozona polaska' }, { key: 'endGeofence', label: 'Geozona dolaska' },
    ],
  },
  events: {
    label: 'Događaji u vožnji',
    description: 'Prekoračenja brzine, RPM, naglo kočenje, geozone…',
    columns: [{ key: 'timestamp', label: 'Vreme' }, { key: 'vehicle', label: 'Vozilo' }, { key: 'driver', label: 'Vozač' }, { key: 'type', label: 'Događaj' }, { key: 'severity', label: 'Ozbiljnost' }, { key: 'value', label: 'Vrednost' }, { key: 'threshold', label: 'Prag' }, { key: 'description', label: 'Opis' }],
  },
  fuel: {
    label: 'Gorivo',
    description: 'Točenja i promene nivoa goriva',
    columns: [{ key: 'timestamp', label: 'Vreme' }, { key: 'vehicle', label: 'Vozilo' }, { key: 'address', label: 'Lokacija' }, { key: 'previousLevel', label: 'Pre (L)' }, { key: 'newLevel', label: 'Posle (L)' }, { key: 'difference', label: 'Razlika (L)' }, { key: 'classification', label: 'Klasifikacija' }],
  },
  maintenance: {
    label: 'Održavanje',
    description: 'Servisi, pregledi i rokovi',
    columns: [{ key: 'vehicle', label: 'Vozilo' }, { key: 'title', label: 'Zadatak' }, { key: 'category', label: 'Kategorija' }, { key: 'dueDate', label: 'Rok' }, { key: 'dueMileage', label: 'Rok (km)' }, { key: 'assignee', label: 'Odgovoran' }, { key: 'priority', label: 'Prioritet' }, { key: 'status', label: 'Status' }],
  },
};

const PERIOD_LABELS: Record<ReportTemplate['period'], string> = { today: 'Danas', yesterday: 'Juče', last7: 'Poslednjih 7 dana', last30: 'Poslednjih 30 dana', thisMonth: 'Tekući mesec' };
const SCHEDULE_LABELS: Record<ReportTemplate['schedule'], string> = { daily: 'Dnevno', weekly: 'Nedeljno', monthly: 'Mesečno', custom: 'Prilagođeno' };
const WEEKDAYS = ['Nedelja', 'Ponedeljak', 'Utorak', 'Sreda', 'Četvrtak', 'Petak', 'Subota'];
const FORMAT_ICON = { pdf: FileText, xlsx: FileSpreadsheet, csv: FileType2 };

function periodRange(p: ReportTemplate['period']): [number, number] {
  const now = new Date();
  switch (p) {
    case 'today': return [startOfDay(now).getTime(), endOfDay(now).getTime()];
    case 'yesterday': return [startOfDay(subDays(now, 1)).getTime(), endOfDay(subDays(now, 1)).getTime()];
    case 'last7': return [startOfDay(subDays(now, 6)).getTime(), endOfDay(now).getTime()];
    case 'last30': return [startOfDay(subDays(now, 29)).getTime(), endOfDay(now).getTime()];
    case 'thisMonth': return [startOfMonth(now).getTime(), endOfDay(now).getTime()];
  }
}

function useReportData() {
  const scope = useScope();
  const lk = useLookups();
  const routes = useAllEnrichedRoutes();
  const maintenance = useDb((s) => s.db.maintenance);
  return (t: ReportTemplate): { rows: Row[]; cols: ColDef[] } => {
    const [from, to] = periodRange(t.period);
    const vehicleOk = (vid: string) => scope.vehicleIds.has(vid) && (!t.vehicleIds.length && !t.groupIds.length ? true : t.vehicleIds.includes(vid) || t.groupIds.some((g) => { const v = lk.vehicles.get(vid); return !!v && inGroup(v, g); }));
    const inRange = (iso: string) => { const x = new Date(iso).getTime(); return x >= from && x <= to; };
    let rows: (Row & { _sort: Record<string, string | number> })[] = [];
    if (t.dataset === 'routes')
      rows = routes.filter((r) => vehicleOk(r.vehicleId) && inRange(r.start)).map((r) => ({
        vehicle: lk.reg(r.vehicleId), driver: lk.empName(r.driverId), start: fmtDateTime(r.start), startAddress: r.startAddress, end: fmtDateTime(r.end), endAddress: r.endAddress, durationMin: fmtDuration(r.durationMin),
        distanceKm: fmtNum(r.distanceKm, 1), maxSpeed: r.maxSpeed, avgSpeed: r.avgSpeed, fuelUsed: fmtNum(r.fuelUsed, 1), avgConsumption: fmtNum(r.avgConsumption, 1), normative: fmtNum(r.normative, 1),
        difference: fmtSigned(r.avgConsumption - r.normative), type: ROUTE_TYPE_LABELS[r.type], eventCount: r.eventCount, startGeofence: r.startGeofence?.name ?? '', endGeofence: r.endGeofence?.name ?? '',
        _sort: { start: r.start, end: r.end, distanceKm: r.distanceKm, fuelUsed: r.fuelUsed, difference: r.avgConsumption - r.normative, maxSpeed: r.maxSpeed, day: r.start.slice(0, 10) },
      }));
    if (t.dataset === 'events')
      rows = [...EVENTS, ...currentChecks().events].filter((e) => vehicleOk(e.vehicleId) && inRange(e.timestamp)).map((e) => ({
        timestamp: fmtDateTime(e.timestamp), vehicle: lk.reg(e.vehicleId), driver: lk.empName(e.driverId), type: EVENT_META[e.type].label, severity: SEVERITY_LABELS[e.severity], value: e.unit ? `${e.value} ${e.unit}` : '', threshold: e.threshold ? `${e.threshold} ${e.unit}` : '', description: e.description,
        _sort: { timestamp: e.timestamp, day: e.timestamp.slice(0, 10) },
      }));
    if (t.dataset === 'fuel')
      rows = FUEL_EVENTS.filter((e) => vehicleOk(e.vehicleId) && inRange(e.timestamp)).map((e) => ({
        timestamp: fmtDateTime(e.timestamp), vehicle: lk.reg(e.vehicleId), address: e.address, previousLevel: fmtNum(e.previousLevel, 1), newLevel: fmtNum(e.newLevel, 1), difference: fmtSigned(e.difference), classification: e.classification === 'refueling' ? 'Točenje' : 'Mogući gubitak',
        _sort: { timestamp: e.timestamp, difference: e.difference, day: e.timestamp.slice(0, 10) },
      }));
    if (t.dataset === 'maintenance')
      rows = maintenance.filter((m) => vehicleOk(m.vehicleId)).map((m) => ({
        vehicle: lk.reg(m.vehicleId), title: m.title, category: MAINTENANCE_CATEGORY_LABELS[m.category], dueDate: fmtDate(m.dueDate), dueMileage: m.dueMileage ?? '', assignee: lk.empName(m.assigneeId), priority: PRIORITY_LABELS[m.priority], status: TASK_STATUS_LABELS[m.status],
        _sort: { dueDate: m.dueDate, day: m.dueDate.slice(0, 10) },
      }));
    const sk = t.sortBy;
    rows.sort((a, b) => {
      const va = a._sort[sk] ?? a[sk];
      const vb = b._sort[sk] ?? b[sk];
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va ?? '').localeCompare(String(vb ?? ''), 'sr');
      return t.sortDir === 'asc' ? r : -r;
    });
    let cols = DATASETS[t.dataset].columns.filter((c) => t.columns.includes(c.key)).sort((a, b) => t.columns.indexOf(a.key) - t.columns.indexOf(b.key));
    if (t.groupBy !== 'none') {
      const gk = t.groupBy === 'day' ? 'day' : t.groupBy;
      rows.sort((a, b) => String(gk === 'day' ? a._sort.day : a[gk]).localeCompare(String(gk === 'day' ? b._sort.day : b[gk]), 'sr'));
      if (gk === 'day') rows = rows.map((r) => ({ ...r, __group: fmtDate(String(r._sort.day)) }));
      else rows = rows.map((r) => ({ ...r, __group: String(r[gk] ?? '') }));
      cols = [{ key: '__group', label: `Grupisano: ${t.groupBy === 'day' ? 'Dan' : t.groupBy === 'vehicle' ? 'Vozilo' : 'Vozač'}` }, ...cols.filter((c) => c.key !== gk)];
    }
    return { rows, cols };
  };
}

export function AutoReportsPage() {
  const scope = useScope();
  const templates = useDb((s) => s.db.reportTemplates).filter((t) => scope.customerIds.has(t.customerId));
  const upsert = useDb((s) => s.upsert);
  const remove = useDb((s) => s.remove);
  const addNotifications = useDb((s) => s.addNotifications);
  const build = useReportData();
  const [edit, setEdit] = useState<ReportTemplate | null | 'new'>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const runNow = async (t: ReportTemplate) => {
    setBusy(t.id);
    try {
      const { rows, cols } = build(t);
      const [from, to] = periodRange(t.period);
      const name = await exportRows(rows, cols.map<ExportColumn<Row>>((c) => ({ key: c.key, label: c.label, value: (r) => r[c.key] })), t.format, { title: t.name, subtitle: `Period: ${fmtDate(from)} – ${fmtDate(to)} · ${rows.length} zapisa`, filename: t.name });
      addNotifications([{ customerId: t.customerId, timestamp: new Date().toISOString(), type: 'report', category: 'report', ruleId: t.id, vehicleId: null, severity: 'low', title: `Izveštaj poslat: ${t.name}`, message: `Ručno pokrenut izveštaj (${t.format.toUpperCase()}, ${rows.length} zapisa) isporučen na: ${t.recipients.join(', ')}.`, channel: 'email', recipients: t.recipients, status: 'delivered', read: false }]);
      upsert('reportTemplates', { ...t, lastRun: new Date().toISOString() }, null);
      toast.success('Izveštaj generisan i poslat', `${name} → ${t.recipients.length} primalaca`);
    } finally {
      setBusy(null);
    }
  };
  return (
    <PageContainer>
      <PageHeader icon={CalendarClock} title="Automatski izveštaji" subtitle="Periodični izveštaji sa automatskom isporukom putem emaila" actions={<Button variant="primary" icon={Plus} onClick={() => setEdit('new')}>Novi izveštaj</Button>} />
      {templates.length === 0 && <EmptyState icon={CalendarClock} title="Nema zakazanih izveštaja" action={<Button variant="primary" icon={Plus} onClick={() => setEdit('new')}>Kreiraj izveštaj</Button>} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {templates.map((t) => {
          const FI = FORMAT_ICON[t.format];
          const next = nextRunOf(t, new Date(Math.max(Date.now(), new Date(t.lastRun ?? t.createdAt).getTime())));
          return (
            <Card key={t.id} className={cn(!t.enabled && 'opacity-60')}>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10"><FI size={19} /></div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-primary">{t.name}</div>
                  <div className="text-xs text-slate-500">{DATASETS[t.dataset].label} · {PERIOD_LABELS[t.period]} · {t.columns.length} kolona</div>
                </div>
                <Switch checked={t.enabled} onChange={(v) => upsert('reportTemplates', { ...t, enabled: v }, 'autoreports.manage', `Izveštaj „${t.name}” ${v ? 'aktiviran' : 'pauziran'}`) && toast.success(v ? 'Izveštaj aktiviran' : 'Izveštaj pauziran')} />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/50">
                <div><div className="text-slate-400">Raspored</div><div className="font-medium">{t.schedule === 'custom' ? <>Cron: <span className="font-mono">{t.customCron || DEFAULT_CRON}</span></> : `${SCHEDULE_LABELS[t.schedule]} u ${t.scheduleTime}`}{t.schedule === 'weekly' && ` · ${WEEKDAYS[t.weekday]}`}{t.schedule === 'monthly' && ` · ${t.monthDay}. u mesecu`}</div></div>
                <div><div className="text-slate-400">Poslednje slanje</div><div className="font-medium">{fmtDateTime(t.lastRun)}</div></div>
                <div><div className="text-slate-400">Sledeće slanje</div><div className="font-medium">{!t.enabled ? 'pauzirano' : next ? fmtDateTime(next) : 'neispravan raspored'}</div></div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1">
                <Badge tone="blue">{t.format.toUpperCase()}</Badge>
                {t.recipients.map((r) => <Badge key={r}>{r}</Badge>)}
              </div>
              <div className="mt-4 flex gap-1.5">
                <Button size="sm" variant="primary" icon={Play} loading={busy === t.id} onClick={() => runNow(t)}>Pokreni sada</Button>
                <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEdit(t)}>Izmeni</Button>
                <Button size="sm" variant="ghost" icon={Trash2} className="ml-auto text-red-600" onClick={async () => { if (await confirmDialog({ title: `Obrisati izveštaj „${t.name}”?`, confirmLabel: 'Obriši' })) remove('reportTemplates', t.id, 'autoreports.manage', `Obrisan automatski izveštaj „${t.name}”`) && toast.success('Izveštaj obrisan'); }} />
              </div>
            </Card>
          );
        })}
      </div>
      <ReportBuilder open={edit !== null} template={edit === 'new' ? null : edit} onClose={() => setEdit(null)} build={build} />
    </PageContainer>
  );
}

function ReportBuilder({ open, template, onClose, build }: { open: boolean; template: ReportTemplate | null; onClose: () => void; build: ReturnType<typeof useReportData> }) {
  const scope = useScope();
  const upsert = useDb((s) => s.upsert);
  const blank = (): ReportTemplate => ({ id: '', customerId: scope.customers[0]?.id ?? '', name: '', dataset: 'routes', columns: ['vehicle', 'driver', 'start', 'distanceKm', 'fuelUsed', 'avgConsumption', 'normative'], groupBy: 'vehicle', sortBy: 'start', sortDir: 'asc', vehicleIds: [], groupIds: [], period: 'yesterday', schedule: 'daily', scheduleTime: '07:00', weekday: 1, monthDay: 1, format: 'pdf', recipients: scope.employee ? [scope.employee.email] : [], enabled: true, lastRun: null, createdAt: new Date().toISOString() });
  const [f, setF] = useState<ReportTemplate>(template ?? blank());
  const [touched, setTouched] = useState(false);
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    if (open) {
      setF(template ?? blank());
      setTouched(false);
      setPreview(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, template?.id]);
  const set = <K extends keyof ReportTemplate>(k: K, v: ReportTemplate[K]) => setF((s) => ({ ...s, [k]: v }));
  const ds = DATASETS[f.dataset];
  const move = (k: string, d: -1 | 1) => {
    const i = f.columns.indexOf(k);
    const j = i + d;
    if (j < 0 || j >= f.columns.length) return;
    const c = [...f.columns];
    [c[i], c[j]] = [c[j], c[i]];
    set('columns', c);
  };
  const errors = { name: !f.name.trim() ? 'Unesite naziv' : null, columns: !f.columns.length ? 'Izaberite kolone' : null, recipients: !f.recipients.length ? 'Unesite primaoce' : null, cron: f.schedule === 'custom' ? cronError(f.customCron) : null };
  const pv = useMemo(() => (preview ? build(f) : null), [preview, f, build]);
  const save = () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    const t = { ...f, id: f.id || uid('rt') };
    if (upsert('reportTemplates', t, 'autoreports.manage', `${template ? 'Izmenjen' : 'Kreiran'} automatski izveštaj „${t.name}”`)) {
      toast.success(template ? 'Izveštaj ažuriran' : 'Izveštaj zakazan', `${t.schedule === 'custom' ? `Cron ${t.customCron}` : `${SCHEDULE_LABELS[t.schedule]} u ${t.scheduleTime}`} · ${t.format.toUpperCase()}`);
      onClose();
    }
  };
  const sortOptions = f.dataset === 'routes' ? ['start', 'distanceKm', 'fuelUsed', 'difference', 'maxSpeed', 'vehicle', 'driver'] : f.dataset === 'maintenance' ? ['dueDate', 'vehicle', 'priority'] : ['timestamp', 'vehicle'];
  const previewCols: Column<Row>[] = (pv?.cols ?? []).map((c) => ({ key: c.key, header: c.label, render: (r) => String(r[c.key] ?? '') }));
  return (
    <Modal open={open} onClose={onClose} icon={CalendarClock} size="2xl" title={template ? 'Izmena automatskog izveštaja' : 'Novi automatski izveštaj'} subtitle="Izaberite podatke, kolone, filtere, raspored i primaoce" footer={<><Button variant="outline" icon={Eye} onClick={() => setPreview(!preview)}>{preview ? 'Sakrij pregled' : 'Pregled podataka'}</Button><span className="flex-1" /><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" onClick={save}>Sačuvaj izveštaj</Button></>}>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-4">
          <Field label="Naziv izveštaja" required error={touched ? errors.name : null}><Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="npr. Nedeljni pregled potrošnje" /></Field>
          <div>
            <div className="mb-1.5 text-xs font-medium text-tertiary">Izvor podataka</div>
            <div className="space-y-1.5">
              {(Object.keys(DATASETS) as ReportDataset[]).map((d) => (
                <button key={d} onClick={() => setF({ ...f, dataset: d, columns: DATASETS[d].columns.slice(0, 6).map((c) => c.key), sortBy: d === 'routes' ? 'start' : d === 'maintenance' ? 'dueDate' : 'timestamp', groupBy: 'none' })} className={cn('w-full rounded-xl px-3 py-2 text-left transition', f.dataset === d ? 'bg-brand-50 ring-1 ring-brand-300 dark:bg-brand-500/10' : 'bg-slate-50 hover:bg-tertiary/50')}>
                  <div className="text-sm font-medium">{DATASETS[d].label}</div>
                  <div className="text-xs text-slate-400">{DATASETS[d].description}</div>
                </button>
              ))}
            </div>
          </div>
          <Field label="Period podataka"><Select value={f.period} onChange={(e) => set('period', e.target.value as ReportTemplate['period'])}>{(Object.keys(PERIOD_LABELS) as ReportTemplate['period'][]).map((p) => <option key={p} value={p}>{PERIOD_LABELS[p]}</option>)}</Select></Field>
          <Field label="Grupe vozila" hint="Prazno = sva dostupna vozila"><MultiSelect options={scope.groups.map((g) => ({ value: g.id, label: g.name }))} value={f.groupIds} onChange={(v) => set('groupIds', v)} /></Field>
          <Field label="Vozila"><MultiSelect options={scope.vehicles.map((v) => ({ value: v.id, label: v.registration }))} value={f.vehicleIds} onChange={(v) => set('vehicleIds', v)} /></Field>
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-tertiary"><span>Kolone i redosled</span><span className="text-slate-400">{f.columns.length} izabrano</span></div>
          {touched && errors.columns && <div className="mb-1 text-xs text-red-600">{errors.columns}</div>}
          <ul className="space-y-1">
            {[...ds.columns].sort((a, b) => { const ia = f.columns.indexOf(a.key), ib = f.columns.indexOf(b.key); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); }).map((c) => {
              const on = f.columns.includes(c.key);
              return (
                <li key={c.key} className={cn('flex items-center gap-2 rounded-lg border px-2.5 py-1.5', on ? 'border-brand-200 bg-white dark:border-brand-500/30 dark:bg-slate-900' : 'border-transparent bg-secondary/40')}>
                  <Checkbox checked={on} onChange={(v) => set('columns', v ? [...f.columns, c.key] : f.columns.filter((x) => x !== c.key))} />
                  <span className={cn('flex-1 text-sm', !on && 'text-slate-400')}>{c.label}</span>
                  {on && (
                    <>
                      <button onClick={() => move(c.key, -1)} className="text-slate-400 hover:text-slate-700"><ArrowUp size={13} /></button>
                      <button onClick={() => move(c.key, 1)} className="text-slate-400 hover:text-slate-700"><ArrowDown size={13} /></button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label="Grupisanje"><Select value={f.groupBy} onChange={(e) => set('groupBy', e.target.value)}><option value="none">Bez grupisanja</option><option value="vehicle">Po vozilu</option>{f.dataset !== 'fuel' && f.dataset !== 'maintenance' && <option value="driver">Po vozaču</option>}<option value="day">Po danu</option></Select></Field>
            <Field label="Sortiranje">
              <div className="flex gap-1">
                <Select value={f.sortBy} onChange={(e) => set('sortBy', e.target.value)}>{sortOptions.map((s) => <option key={s} value={s}>{ds.columns.find((c) => c.key === s)?.label ?? s}</option>)}</Select>
                <Button size="icon" variant="outline" icon={f.sortDir === 'asc' ? ArrowUp : ArrowDown} onClick={() => set('sortDir', f.sortDir === 'asc' ? 'desc' : 'asc')} aria-label={f.sortDir === 'asc' ? 'Rastući redosled' : 'Opadajući redosled'} title={f.sortDir === 'asc' ? 'Rastući redosled' : 'Opadajući redosled'} />
              </div>
            </Field>
          </div>
        </div>
        <div className="space-y-4">
          <Field label="Raspored slanja"><Segmented value={f.schedule} onChange={(v) => setF((s) => ({ ...s, schedule: v, customCron: v === 'custom' ? s.customCron || DEFAULT_CRON : s.customCron }))} options={(Object.keys(SCHEDULE_LABELS) as ReportTemplate['schedule'][]).map((s) => ({ id: s, label: SCHEDULE_LABELS[s] }))} /></Field>
          <div className="grid grid-cols-2 gap-3">
            {f.schedule !== 'custom' && <Field label="Vreme"><Input type="time" value={f.scheduleTime} onChange={(e) => set('scheduleTime', e.target.value)} /></Field>}
            {f.schedule === 'weekly' && <Field label="Dan u nedelji"><Select value={f.weekday} onChange={(e) => set('weekday', Number(e.target.value))}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</Select></Field>}
            {f.schedule === 'monthly' && <Field label="Dan u mesecu"><Select value={f.monthDay} onChange={(e) => set('monthDay', Number(e.target.value))}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{i + 1}.</option>)}</Select></Field>}
            {f.schedule === 'custom' && <Field label="Izraz (cron)" className="col-span-2" error={touched ? errors.cron : null} hint="Standardni cron izraz (min sat dan mesec dan-u-nedelji), npr. 0 7 * * 1-5 = radnim danima u 07:00"><Input value={f.customCron ?? DEFAULT_CRON} invalid={touched && !!errors.cron} onChange={(e) => set('customCron', e.target.value)} className="font-mono" /></Field>}
          </div>
          <Field label="Format izveštaja"><Segmented value={f.format} onChange={(v) => set('format', v)} options={[{ id: 'pdf', label: 'PDF', icon: FileText }, { id: 'xlsx', label: 'Excel', icon: FileSpreadsheet }, { id: 'csv', label: 'CSV', icon: FileType2 }]} /></Field>
          <Field label="Primaoci" required error={touched ? errors.recipients : null} hint="Enter dodaje novu email adresu"><MultiSelect allowCustom options={Array.from(new Set([...scope.employees.map((e) => e.email), ...scope.customers.map((c) => c.email)])).map((e) => ({ value: e, label: e }))} value={f.recipients} onChange={(v) => set('recipients', v)} /></Field>
          <div className="flex items-center gap-2"><Switch checked={f.enabled} onChange={(v) => set('enabled', v)} label="Aktivan raspored" /></div>
        </div>
      </div>
      {pv && (
        <div className="mt-5">
          <div className="mb-2 text-xs font-medium text-slate-500">Pregled: {pv.rows.length} zapisa (prvih 8)</div>
          <DataTable rows={pv.rows.slice(0, 8).map((r, i) => ({ ...r, __i: i }))} columns={previewCols} rowKey={(r) => String(r.__i)} hideSearch dense pageSize={8} stickyHeader={false} />
        </div>
      )}
    </Modal>
  );
}
