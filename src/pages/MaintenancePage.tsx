import { useMemo, useState } from 'react';
import { addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import { AlarmClock, CalendarDays, CalendarRange, CheckCircle2, ChevronLeft, ChevronRight, Clock, Mail, Pencil, Plus, Repeat, Table2, Wrench } from 'lucide-react';
import { Badge, Button, DataTable, Field, Input, Modal, PageHeader, Segmented, Select, StatCard, cn, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { toast } from '@/store/toast';
import { MaintenanceTaskModal, nextOccurrence } from '@/components/forms/MaintenanceTaskModal';
import { MAINTENANCE_CATEGORY_LABELS, PRIORITY_LABELS, PRIORITY_TONE, RECURRENCE_LABELS, TASK_STATUS_LABELS } from '@/lib/labels';
import { fmtDate, fmtKm, fmtMonth } from '@/lib/format';
import type { MaintenanceTask } from '@/types';

type Bucket = 'overdue' | 'today' | 'week' | 'upcoming' | 'completed';

export function bucketOf(t: MaintenanceTask): Bucket {
  if (t.status === 'completed') return 'completed';
  const today = startOfDay(new Date()).getTime();
  const d = startOfDay(new Date(t.dueDate)).getTime();
  if (d < today) return 'overdue';
  if (d === today) return 'today';
  if (d <= today + 7 * 86400000) return 'week';
  return 'upcoming';
}

const BUCKETS: { id: Bucket; label: string; tone: 'red' | 'amber' | 'blue' | 'slate' | 'green'; icon: typeof Clock }[] = [
  { id: 'overdue', label: 'Kasni', tone: 'red', icon: AlarmClock },
  { id: 'today', label: 'Danas', tone: 'amber', icon: Clock },
  { id: 'week', label: 'Ove nedelje', tone: 'blue', icon: CalendarDays },
  { id: 'upcoming', label: 'Predstojeće', tone: 'slate', icon: CalendarRange },
  { id: 'completed', label: 'Završeno', tone: 'green', icon: CheckCircle2 },
];

export function MaintenancePage() {
  const scope = useScope();
  const lk = useLookups();
  const all = useDb((s) => s.db.maintenance);
  const upsert = useDb((s) => s.upsert);
  const tasks = useMemo(() => all.filter((t) => scope.vehicleIds.has(t.vehicleId)), [all, scope.vehicleIds]);
  const [view, setView] = useState<'table' | 'calendar'>('table');
  const [bucket, setBucket] = useState<Bucket | null>(null);
  const [cat, setCat] = useState('');
  const [modal, setModal] = useState<{ task: MaintenanceTask | null; date?: Date } | null>(null);
  const [resched, setResched] = useState<MaintenanceTask | null>(null);
  const canManage = scope.can('maintenance.manage');
  const counts = useMemo(() => tasks.reduce<Record<Bucket, number>>((a, t) => ((a[bucketOf(t)]++), a), { overdue: 0, today: 0, week: 0, upcoming: 0, completed: 0 }), [tasks]);
  const rows = tasks.filter((t) => (!bucket || bucketOf(t) === bucket) && (!cat || t.category === cat));

  const complete = (t: MaintenanceTask) => {
    if (!upsert('maintenance', { ...t, status: 'completed', completedAt: new Date().toISOString() }, 'maintenance.manage', `Završen zadatak „${t.title}” (${lk.reg(t.vehicleId)})`)) return;
    const next = nextOccurrence(t);
    if (next) upsert('maintenance', next, null, `Kreiran sledeći ponavljajući zadatak „${t.title}” – rok ${fmtDate(next.dueDate)}`);
    toast.success('Zadatak označen kao završen', next ? `Sledeći termin (${RECURRENCE_LABELS[t.recurrence].toLowerCase()}): ${fmtDate(next.dueDate)}` : t.title);
  };

  const cols: Column<MaintenanceTask>[] = [
    { key: 'vehicle', header: 'Vozilo', render: (t) => <b className="font-semibold text-primary">{lk.reg(t.vehicleId)}</b>, sortValue: (t) => lk.reg(t.vehicleId) },
    { key: 'cat', header: 'Kategorija', render: (t) => MAINTENANCE_CATEGORY_LABELS[t.category], sortValue: (t) => t.category, hideOnMobile: true },
    { key: 'title', header: 'Opis', render: (t) => <div className="max-w-[280px]"><div className="truncate font-medium">{t.title}</div><div className="truncate text-xs text-slate-400">{t.description}</div></div>, sortValue: (t) => t.title },
    {
      key: 'due',
      header: 'Rok',
      render: (t) => {
        const b = bucketOf(t);
        return <span className={cn(b === 'overdue' && 'font-semibold text-red-600', b === 'today' && 'font-semibold text-amber-600')}>{fmtDate(t.dueDate)}</span>;
      },
      sortValue: (t) => t.dueDate,
    },
    { key: 'km', header: 'Rok km', render: (t) => (t.dueMileage ? fmtKm(t.dueMileage, 0) : '—'), sortValue: (t) => t.dueMileage, align: 'right', hideOnMobile: true },
    { key: 'as', header: 'Zaposleni', render: (t) => lk.empName(t.assigneeId), hideOnMobile: true },
    { key: 'pr', header: 'Prioritet', render: (t) => <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABELS[t.priority]}</Badge>, sortValue: (t) => ({ low: 0, medium: 1, high: 2 })[t.priority] },
    { key: 'st', header: 'Status', render: (t) => <Badge tone={t.status === 'completed' ? 'green' : t.status === 'in_progress' ? 'blue' : bucketOf(t) === 'overdue' ? 'red' : 'slate'} dot>{bucketOf(t) === 'overdue' && t.status !== 'completed' ? 'Kasni' : TASK_STATUS_LABELS[t.status]}</Badge>, sortValue: (t) => t.status },
    { key: 'notify', header: 'Obav.', render: (t) => <span className="flex items-center gap-1 text-slate-400">{t.notify.email && <Mail size={13} className="text-brand-500" />}{t.recurrence !== 'none' && <Repeat size={13} />}</span>, hideOnMobile: true },
    ...(canManage
      ? [{
          key: 'act', header: '', align: 'right' as const,
          render: (t: MaintenanceTask) => (
            <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
              {t.status !== 'completed' && <Button size="xs" variant="success" icon={CheckCircle2} onClick={() => complete(t)}>Završi</Button>}
              {t.status !== 'completed' && <Button size="xs" variant="outline" icon={CalendarDays} onClick={() => setResched(t)}>Pomeri</Button>}
              <Button size="icon-sm" variant="ghost" icon={Pencil} onClick={() => setModal({ task: t })} aria-label={`Izmeni zadatak ${t.title}`} title="Izmeni" />
            </div>
          ),
        }]
      : []),
  ];

  return (
    <PageContainer>
      <PageHeader
        icon={Wrench}
        title="Održavanje i rokovi"
        subtitle="Servisi, tehnički pregledi, osiguranje, oprema i ponavljajući zadaci"
        actions={
          <>
            <Segmented value={view} onChange={setView} options={[{ id: 'table', label: 'Tabela', icon: Table2 }, { id: 'calendar', label: 'Kalendar', icon: CalendarDays }]} />
            {canManage && <Button variant="primary" icon={Plus} onClick={() => setModal({ task: null })}>Novi zadatak</Button>}
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        {BUCKETS.map((b) => (
          <StatCard key={b.id} icon={b.icon} label={b.label} value={counts[b.id]} tone={b.tone === 'slate' ? 'slate' : b.tone} onClick={() => setBucket(bucket === b.id ? null : b.id)} active={bucket === b.id} />
        ))}
      </div>
      {view === 'table' ? (
        <DataTable
          rows={rows}
          columns={cols}
          rowKey={(t) => t.id}
          onRowClick={(t) => canManage && setModal({ task: t })}
          searchText={(t) => `${t.title} ${lk.reg(t.vehicleId)} ${t.description}`}
          initialSort={{ key: 'due', dir: 'asc' }}
          toolbar={
            <>
              <Select inputSize="sm" value={cat} onChange={(e) => setCat(e.target.value)} className="w-44!"><option value="">Sve kategorije</option>{Object.entries(MAINTENANCE_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
              {bucket && <Button size="sm" variant="ghost" onClick={() => setBucket(null)}>Prikaži sve</Button>}
            </>
          }
        />
      ) : (
        <MaintenanceCalendar tasks={rows} onTask={(t) => (canManage ? setModal({ task: t }) : undefined)} onDay={(d) => canManage && setModal({ task: null, date: d })} />
      )}
      <MaintenanceTaskModal open={!!modal} onClose={() => setModal(null)} task={modal?.task ?? null} defaultDate={modal?.date} />
      <RescheduleModal task={resched} onClose={() => setResched(null)} />
    </PageContainer>
  );
}

function RescheduleModal({ task, onClose }: { task: MaintenanceTask | null; onClose: () => void }) {
  const upsert = useDb((s) => s.upsert);
  const [d, setD] = useState('');
  if (!task) return null;
  const val = d || format(addDays(new Date(task.dueDate), 7), 'yyyy-MM-dd');
  return (
    <Modal open onClose={onClose} icon={CalendarDays} size="sm" title="Pomeranje roka" subtitle={task.title} footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" onClick={() => { if (upsert('maintenance', { ...task, dueDate: new Date(`${val}T09:00:00`).toISOString() }, 'maintenance.manage', `Pomeren rok zadatka „${task.title}” na ${fmtDate(val)}`)) { toast.success('Rok pomeren', fmtDate(val)); setD(''); onClose(); } }}>Sačuvaj</Button></>}>
      <div className="space-y-3">
        <div className="text-xs text-slate-500">Trenutni rok: <b>{fmtDate(task.dueDate)}</b></div>
        <Field label="Novi rok"><Input type="date" value={val} onChange={(e) => setD(e.target.value)} /></Field>
        <div className="flex gap-1.5">{[1, 3, 7, 14, 30].map((n) => <Button key={n} size="xs" variant="outline" onClick={() => setD(format(addDays(new Date(task.dueDate), n), 'yyyy-MM-dd'))}>+{n} d</Button>)}</div>
      </div>
    </Modal>
  );
}

export function MaintenanceCalendar({ tasks, onTask, onDay }: { tasks: MaintenanceTask[]; onTask: (t: MaintenanceTask) => void; onDay: (d: Date) => void }) {
  const lk = useLookups();
  const [month, setMonth] = useState(startOfMonth(new Date()));
  const days = eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) });
  const tone = (t: MaintenanceTask) => {
    const b = bucketOf(t);
    return b === 'completed' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 line-through' : b === 'overdue' ? 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300' : t.priority === 'high' ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300' : 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-200';
  };
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <div className="text-base font-semibold capitalize">{fmtMonth(month)}</div>
        <div className="flex gap-1">
          <Button size="icon-sm" variant="ghost" icon={ChevronLeft} onClick={() => setMonth(addMonths(month, -1))} aria-label="Prethodni mesec" title="Prethodni mesec" />
          <Button size="sm" variant="outline" onClick={() => setMonth(startOfMonth(new Date()))}>Danas</Button>
          <Button size="icon-sm" variant="ghost" icon={ChevronRight} onClick={() => setMonth(addMonths(month, 1))} aria-label="Sledeći mesec" title="Sledeći mesec" />
        </div>
      </div>
      <div className="grid grid-cols-7 border-b border-slate-100 text-center text-xs font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800">
        {['Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub', 'Ned'].map((d) => <div key={d} className="py-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const list = tasks.filter((t) => isSameDay(new Date(t.dueDate), d));
          const isToday = isSameDay(d, new Date());
          return (
            <div
              key={d.toISOString()}
              role="button"
              tabIndex={0}
              aria-label={`${format(d, 'd. M. yyyy.')} – ${list.length ? `${list.length} zadataka` : 'nema zadataka'}, dodaj zadatak`}
              onClick={() => onDay(d)}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                  e.preventDefault();
                  onDay(d);
                }
              }}
              className={cn('group min-h-[104px] cursor-pointer border-b border-r border-secondary p-1.5 outline-brand transition hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2', !isSameMonth(d, month) && 'bg-secondary')}
            >
              <div className="mb-1 flex items-center justify-between">
                <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-xs', isToday ? 'bg-brand-600 font-bold text-white' : isSameMonth(d, month) ? 'text-secondary' : 'text-slate-300 dark:text-slate-600')}>{format(d, 'd')}</span>
                <Plus size={14} aria-hidden className="text-fg-quaternary opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
              </div>
              <div className="space-y-0.5">
                {list.slice(0, 3).map((t) => (
                  <button key={t.id} onClick={(e) => { e.stopPropagation(); onTask(t); }} className={cn('block w-full truncate rounded-sm px-1.5 py-0.5 text-left text-xs font-medium', tone(t))} title={`${lk.reg(t.vehicleId)} – ${t.title}`}>
                    {lk.reg(t.vehicleId)} · {t.title}
                  </button>
                ))}
                {list.length > 3 && <div className="px-1 text-xs text-slate-400">+{list.length - 3} još</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
