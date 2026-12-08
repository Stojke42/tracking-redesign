import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import {
  Activity,
  Building2,
  Car,
  Check,
  CircleUser,
  Clock,
  Eye,
  EyeOff,
  Gauge,
  IdCard,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Nfc,
  Pencil,
  Phone,
  Route as RouteIcon,
  ShieldCheck,
  Siren,
  X,
} from 'lucide-react';
import { Avatar, Badge, Button, Card, CardHeader, DateRangePicker, EmptyState, Field, Input, KeyValue, StatCard, Tabs, cn } from '@/components/ui';
import { presetRange } from '@/components/ui/forms';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useOwnRoutes, useScope } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { toast } from '@/store/toast';
import { FleetMap, FitBounds, RouteLayer } from '@/components/map/FleetMap';
import { ExportMenu, useRouteExport } from '@/components/tracking/RouteTable';
import { ROLE_LABELS, ROUTE_TYPE_LABELS, ROUTE_TYPE_TONE, INVENTORY_STATUS_LABELS } from '@/lib/labels';
import { PERMISSION_LABELS } from '@/lib/permissions';
import { PASSWORD_RULES } from '@/lib/account';
import { fmtDate, fmtDateTime, fmtDuration, fmtKm, fmtKmh, fmtL, fmtTime } from '@/lib/format';
import { EVENTS_BY_ROUTE, ROUTE_POINTS } from '@/lib/seed';
import { routeEvents } from '@/hooks/useChecks';
import { fmtSchedule } from '@/lib/workHours';
import type { LatLng } from '@/lib/geo';

type Tab = 'overview' | 'trips' | 'security';
const VIOLATIONS = ['speeding', 'harsh_braking', 'harsh_acceleration', 'rpm'];
const dayKey = (iso: string) => format(new Date(iso), 'yyyy-MM-dd');

export function ProfilePage() {
  const scope = useScope();
  const lk = useLookups();
  const db = useDb((s) => s.db);
  const ownRoutes = useOwnRoutes();
  const [tab, setTab] = useState<Tab>('overview');
  const user = scope.user;
  if (!user) return null;
  const emp = scope.employee;
  const card = emp?.rfidCardId ? db.inventory.find((i) => i.id === emp.rfidCardId) ?? null : null;
  const hasCard = !!card && card.status === 'active';
  const customerNames = emp ? [lk.customers.get(emp.customerId)?.name] : user.customerIds ? user.customerIds.map((c) => lk.customers.get(c)?.name) : ['Sve kompanije na platformi'];

  return (
    <PageContainer>
      <Card className="mb-5 overflow-hidden" padded={false}>
        <div className="h-20 bg-linear-to-r from-navy-900 via-navy-800 to-brand-700" />
        <div className="flex flex-col gap-4 px-5 pb-5 sm:flex-row sm:items-end">
          <div className="-mt-10 rounded-full ring-4 ring-white dark:ring-slate-900">
            <Avatar name={user.name} color={user.avatarColor} size={80} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold text-primary">{user.name}</h1>
              <Badge tone="blue">{ROLE_LABELS[user.role]}</Badge>
              {hasCard && <Badge tone="green" icon={Nfc}>RFID kartica</Badge>}
            </div>
            <div className="mt-0.5 text-sm text-slate-500">
              {emp?.position ?? user.title} · {customerNames.filter(Boolean).join(', ')}
            </div>
          </div>
          <div className="flex flex-col gap-1 text-xs text-slate-500 sm:items-end">
            <span className="inline-flex items-center gap-1.5"><Mail size={13} /> {user.email}</span>
            {(emp?.phone || db.accounts[user.id]?.phone) && <span className="inline-flex items-center gap-1.5"><Phone size={13} /> {emp?.phone || db.accounts[user.id]?.phone}</span>}
          </div>
        </div>
      </Card>

      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Pregled', icon: CircleUser },
          ...(hasCard ? [{ id: 'trips' as const, label: 'Moje vožnje', icon: RouteIcon, count: ownRoutes.length }] : []),
          { id: 'security', label: 'Lozinka i prijava', icon: ShieldCheck },
        ]}
      />

      {tab === 'overview' && <Overview onTrips={() => setTab('trips')} />}
      {tab === 'trips' && hasCard && <MyTrips />}
      {tab === 'security' && <Security />}
    </PageContainer>
  );
}

/* ------------------------------------------------------------------ */

function Overview({ onTrips }: { onTrips: () => void }) {
  const scope = useScope();
  const lk = useLookups();
  const db = useDb((s) => s.db);
  const ownRoutes = useOwnRoutes();
  const nav = useNavigate();
  const user = scope.user!;
  const emp = scope.employee;
  const card = emp?.rfidCardId ? db.inventory.find((i) => i.id === emp.rfidCardId) ?? null : null;
  const vehicles = emp ? db.vehicles.filter((v) => v.defaultDriverId === emp.id || db.driverIdentifications.some((i) => i.vehicleId === v.id && i.activeDriverId === emp.id)) : [];
  const week = presetRange('last7')!;
  const weekRoutes = ownRoutes.filter((r) => dayKey(r.start) >= week[0]);
  const activity = db.activityLog.filter((a) => a.userName === user.name).slice(0, 6);

  return (
    <div className="grid gap-5 xl:grid-cols-3">
      <BasicDataCard className="xl:col-span-2" />

      <Card>
        <CardHeader title="Identifikaciona kartica" icon={Nfc} />
        {card ? (
          <>
            <div className="relative overflow-hidden rounded-xl bg-linear-to-br from-navy-900 to-brand-700 p-4 text-white shadow-lg">
              <Nfc size={64} className="absolute -right-3 -top-3 opacity-10" />
              <div className="text-xs uppercase tracking-[0.18em] text-white/60">RFID · {String(card.attributes.format ?? '')}</div>
              <div className="mt-5 font-mono text-lg font-semibold tracking-widest">{card.identifier}</div>
              <div className="mt-3 flex items-end justify-between text-xs text-white/70">
                <span>{user.name}</span>
                <span>Izdata {fmtDate(card.attributes.issuedAt as string)}</span>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-xs">
              <Badge tone={INVENTORY_STATUS_LABELS[card.status]?.tone ?? 'slate'} dot>{INVENTORY_STATUS_LABELS[card.status]?.label ?? card.status}</Badge>
              <span className="text-slate-500">{card.validUntil ? `Važi do ${fmtDate(card.validUntil)}` : 'Bez roka važenja'}</span>
            </div>
            {card.status === 'active' ? (
              <div className="mt-4 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                <div className="text-xs text-slate-500">Vožnje identifikovane karticom · poslednjih 7 dana</div>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="text-2xl font-semibold">{weekRoutes.length}</span>
                  <span className="text-sm text-slate-500">{fmtKm(weekRoutes.reduce((s, r) => s + r.distanceKm, 0), 0)}</span>
                </div>
                <Button size="sm" variant="primary" icon={RouteIcon} className="mt-3 w-full" onClick={onTrips}>Pogledaj moje vožnje</Button>
              </div>
            ) : (
              <p className="mt-3 text-xs text-amber-600">Kartica nije aktivna – pregled vožnji nije dostupan.</p>
            )}
          </>
        ) : (
          <EmptyState icon={IdCard} title="Nemate dodeljenu karticu" description="Pregled sopstvenih vožnji dostupan je kada vam administrator dodeli RFID karticu za identifikaciju vozača." />
        )}
      </Card>

      <Card>
        <CardHeader title={emp ? 'Zaposlenje' : 'Nalog'} icon={Building2} />
        <KeyValue
          cols={1}
          items={
            emp
              ? [
                  { label: 'Kompanija', value: lk.customers.get(emp.customerId)?.name ?? '—' },
                  { label: 'Pozicija', value: emp.position },
                  { label: 'Grupe', value: <div className="flex flex-wrap gap-1">{emp.groupIds.map((g) => lk.groups.get(g)).filter(Boolean).map((g) => <Badge key={g!.id}><span className="mr-1 inline-block h-2 w-2 rounded-xs" style={{ background: g!.color }} />{g!.name}</Badge>)}</div> },
                  { label: 'Zaposlen od', value: fmtDate(emp.hiredAt) },
                  { label: 'Radno vreme', value: fmtSchedule(emp.workSchedule) },
                  { label: 'Vozačke kategorije', value: emp.licenseCategories.join(', ') || '—' },
                ]
              : [
                  { label: 'Uloga', value: ROLE_LABELS[user.role] },
                  { label: 'Opseg pristupa', value: user.customerIds ? user.customerIds.map((c) => lk.customers.get(c)?.name).join(', ') : 'Cela platforma' },
                  { label: 'Opis', value: user.description },
                ]
          }
        />
        <p className="mt-3 text-xs text-slate-400">Podatke o zaposlenju menja administrator vaše kompanije.</p>
      </Card>

      {emp && (
        <Card>
          <CardHeader title="Moja vozila" icon={Car} />
          <ul className="space-y-1.5">
            {vehicles.map((v) => {
              const active = db.driverIdentifications.find((i) => i.vehicleId === v.id)?.activeDriverId === emp.id;
              return (
                <li key={v.id}>
                  <button
                    onClick={() => scope.can('garage.view') && scope.vehicleIds.has(v.id) && nav(`/garage/vehicles/${v.id}`)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-primary_hover"
                  >
                    <Car size={15} className="text-slate-400" />
                    <b className="text-sm">{v.registration}</b>
                    <span className="truncate text-xs text-slate-500">{v.name}</span>
                    <span className="ml-auto flex gap-1">
                      {v.defaultDriverId === emp.id && <Badge>podrazumevano</Badge>}
                      {active && <Badge tone="green">aktivni vozač</Badge>}
                    </span>
                  </button>
                </li>
              );
            })}
            {vehicles.length === 0 && <li className="text-xs text-slate-400">Nemate dodeljeno vozilo.</li>}
          </ul>
        </Card>
      )}

      <Card className={cn(!emp && 'xl:col-span-2')}>
        <CardHeader title="Moja prava pristupa" subtitle={ROLE_LABELS[user.role]} icon={ShieldCheck} />
        <div className="flex flex-wrap gap-1">
          {Array.from(scope.perms).map((p) => (
            <Badge key={p} tone={emp?.extraPermissions.includes(p) ? 'violet' : 'blue'}>{PERMISSION_LABELS[p]}</Badge>
          ))}
        </div>
        {!!emp?.extraPermissions.length && <p className="mt-2 text-xs text-violet-600">Ljubičasto: prava dodeljena pojedinačno</p>}
      </Card>

      <Card>
        <CardHeader title="Poslednje aktivnosti" icon={Activity} />
        <ul className="space-y-2.5">
          {activity.map((a) => (
            <li key={a.id} className="flex gap-2.5 text-sm">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
              <div className="min-w-0">
                <div className="truncate">{a.action}</div>
                <div className="text-xs text-slate-400">{fmtDateTime(a.timestamp)}</div>
              </div>
            </li>
          ))}
          {activity.length === 0 && <li className="text-xs text-slate-400">Nema zabeleženih aktivnosti.</li>}
        </ul>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function BasicDataCard({ className }: { className?: string }) {
  const scope = useScope();
  const db = useDb((s) => s.db);
  const save = useDb((s) => s.updateOwnProfile);
  const user = scope.user!;
  const emp = scope.employee;
  const acc = db.accounts[user.id];
  const initial = () => ({
    firstName: emp?.firstName ?? '',
    lastName: emp?.lastName ?? '',
    name: user.name,
    phone: emp?.phone ?? acc?.phone ?? '',
    address: emp?.address ?? '',
    birthDate: emp?.birthDate ? format(new Date(emp.birthDate), 'yyyy-MM-dd') : '',
  });
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState(initial);
  const [touched, setTouched] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const errors = {
    firstName: emp && !f.firstName.trim() ? 'Unesite ime' : null,
    lastName: emp && !f.lastName.trim() ? 'Unesite prezime' : null,
    name: !emp && !f.name.trim() ? 'Unesite ime i prezime' : null,
    phone: f.phone.trim() && !/^\+?[\d\s/()-]{6,20}$/.test(f.phone.trim()) ? 'Neispravan broj telefona' : null,
    birthDate: f.birthDate && f.birthDate > format(new Date(), 'yyyy-MM-dd') ? 'Datum ne može biti u budućnosti' : null,
  };
  const invalid = Object.values(errors).some(Boolean);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (invalid) return;
    const ok = save(
      emp
        ? { firstName: f.firstName, lastName: f.lastName, phone: f.phone, address: f.address, birthDate: f.birthDate ? new Date(`${f.birthDate}T00:00:00`).toISOString() : emp.birthDate }
        : { name: f.name, phone: f.phone },
    );
    if (ok) {
      toast.success('Podaci su sačuvani', 'Vaš profil je ažuriran.');
      setEditing(false);
      setTouched(false);
    }
  };
  const cancel = () => {
    setF(initial());
    setEditing(false);
    setTouched(false);
  };
  const err = (k: keyof typeof errors) => (touched ? errors[k] : null);

  return (
    <Card className={className}>
      <CardHeader
        title="Osnovni podaci"
        icon={IdCard}
        actions={!editing && <Button size="sm" variant="outline" icon={Pencil} onClick={() => { setF(initial()); setEditing(true); }}>Izmeni</Button>}
      />
      {!editing ? (
        <KeyValue
          cols={3}
          items={[
            ...(emp ? [{ label: 'Ime', value: emp.firstName }, { label: 'Prezime', value: emp.lastName }] : [{ label: 'Ime i prezime', value: user.name }]),
            { label: 'Email (korisničko ime)', value: user.email },
            { label: 'Telefon', value: emp?.phone || acc?.phone || '—' },
            ...(emp ? [{ label: 'Adresa', value: emp.address || '—' }, { label: 'Datum rođenja', value: fmtDate(emp.birthDate) }] : []),
          ]}
        />
      ) : (
        <form onSubmit={submit} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            {emp ? (
              <>
                <Field label="Ime" required error={err('firstName')}><Input value={f.firstName} invalid={!!err('firstName')} onChange={(e) => set('firstName', e.target.value)} autoFocus /></Field>
                <Field label="Prezime" required error={err('lastName')}><Input value={f.lastName} invalid={!!err('lastName')} onChange={(e) => set('lastName', e.target.value)} /></Field>
              </>
            ) : (
              <Field label="Ime i prezime" required error={err('name')} className="sm:col-span-2"><Input value={f.name} invalid={!!err('name')} onChange={(e) => set('name', e.target.value)} autoFocus /></Field>
            )}
            <Field label="Email (korisničko ime)" hint="Email za prijavu menja administrator.">
              <Input value={user.email} icon={Lock} disabled />
            </Field>
            <Field label="Telefon" error={err('phone')}><Input type="tel" icon={Phone} value={f.phone} invalid={!!err('phone')} placeholder="+381 6x xxx xxxx" onChange={(e) => set('phone', e.target.value)} /></Field>
            {emp && (
              <>
                <Field label="Adresa"><Input icon={MapPin} value={f.address} onChange={(e) => set('address', e.target.value)} placeholder="Grad, ulica i broj" /></Field>
                <Field label="Datum rođenja" error={err('birthDate')}><Input type="date" value={f.birthDate} invalid={!!err('birthDate')} onChange={(e) => set('birthDate', e.target.value)} /></Field>
              </>
            )}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" icon={X} onClick={cancel}>Otkaži</Button>
            <Button type="submit" variant="primary" icon={Check}>Sačuvaj izmene</Button>
          </div>
        </form>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function MyTrips() {
  const lk = useLookups();
  const routes = useOwnRoutes();
  const doExport = useRouteExport();
  const [[from, to], setRange] = useState(() => presetRange('last7')!);
  const list = useMemo(() => routes.filter((r) => { const d = dayKey(r.start); return d >= from && d <= to; }), [routes, from, to]);
  const [selId, setSelId] = useState<string | null>(null);
  const sel = list.find((r) => r.id === selId) ?? list[0] ?? null;
  const points: LatLng[] = useMemo(() => (sel ? (ROUTE_POINTS[sel.id] ?? []).map((p) => [p[1], p[2]] as LatLng) : []), [sel]);
  const km = list.reduce((s, r) => s + r.distanceKm, 0);
  const minutes = list.reduce((s, r) => s + r.durationMin, 0);
  const violations = list.reduce((s, r) => s + (EVENTS_BY_ROUTE[r.id] ?? []).filter((e) => VIOLATIONS.includes(e.type)).length, 0);
  const selEvents = sel ? routeEvents(sel.id) : [];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <DateRangePicker from={from} to={to} onChange={(a, b) => { setRange([a, b]); setSelId(null); }} />
        <div className="ml-auto">
          <ExportMenu onExport={(fmt) => doExport(list, fmt, `Moje vožnje · ${fmtDate(from)} – ${fmtDate(to)} · ${list.length} vožnji`)} />
        </div>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={RouteIcon} label="Vožnji" value={list.length} tone="blue" />
        <StatCard icon={Gauge} label="Pređeno" value={fmtKm(km, 0)} tone="green" />
        <StatCard icon={Clock} label="Vreme vožnje" value={fmtDuration(minutes)} tone="violet" />
        <StatCard icon={Siren} label="Prekršaji" value={violations} tone={violations ? 'red' : 'slate'} />
      </div>
      {list.length === 0 ? (
        <Card><EmptyState icon={RouteIcon} title="Nema vožnji u izabranom periodu" description="Izaberite drugi period da biste videli vožnje identifikovane vašom karticom." /></Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <Card padded={false} className="flex max-h-[640px] flex-col overflow-hidden">
            <div className="border-b border-slate-100 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800">{list.length} vožnji</div>
            <ul className="thin-scroll flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {list.map((r) => (
                <li key={r.id}>
                  <button
                    onClick={() => setSelId(r.id)}
                    className={cn('w-full px-4 py-3 text-left transition hover:bg-primary_hover/50', sel?.id === r.id && 'bg-brand-50/70 dark:bg-brand-500/10')}
                  >
                    <div className="flex items-center gap-2 text-sm">
                      <b>{fmtDate(r.start)}</b>
                      <span className="text-slate-500">{fmtTime(r.start)} – {fmtTime(r.end)}</span>
                      <Badge tone={ROUTE_TYPE_TONE[r.type]} className="ml-auto">{ROUTE_TYPE_LABELS[r.type]}</Badge>
                    </div>
                    <div className="mt-1 truncate text-xs text-tertiary">{r.startAddress} → {r.endAddress}</div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1"><Car size={12} /> {lk.reg(r.vehicleId)}</span>
                      <span>{fmtKm(r.distanceKm)}</span>
                      <span>{fmtDuration(r.durationMin)}</span>
                      {r.eventCount > 0 && <span className="text-amber-600">{r.eventCount} događaja</span>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          {sel && (
            <Card padded={false} className="overflow-hidden">
              <div className="h-[380px]">
                <FleetMap controls={false}>
                  <RouteLayer routeId={sel.id} events={selEvents} vehicleType={lk.vehicles.get(sel.vehicleId)?.type} />
                  <FitBounds points={points} nonce={sel.id} padding={[40, 40]} />
                </FleetMap>
              </div>
              <div className="p-5">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{fmtDateTime(sel.start)} – {fmtTime(sel.end)}</h3>
                  <Badge tone={ROUTE_TYPE_TONE[sel.type]}>{ROUTE_TYPE_LABELS[sel.type]} vožnja</Badge>
                </div>
                <div className="mb-4 space-y-1.5 text-sm">
                  <div className="flex gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />{sel.startAddress}</div>
                  <div className="flex gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-red-500" />{sel.endAddress}</div>
                </div>
                <KeyValue
                  cols={3}
                  items={[
                    { label: 'Vozilo', value: lk.reg(sel.vehicleId) },
                    { label: 'Pređeno', value: fmtKm(sel.distanceKm) },
                    { label: 'Trajanje', value: fmtDuration(sel.durationMin) },
                    { label: 'Prosečna brzina', value: fmtKmh(sel.avgSpeed) },
                    { label: 'Maks. brzina', value: fmtKmh(sel.maxSpeed) },
                    { label: 'Potrošnja', value: fmtL(sel.fuelUsed) },
                  ]}
                />
                {selEvents.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {selEvents.slice(0, 8).map((e) => <Badge key={e.id} tone={e.severity === 'high' ? 'red' : e.severity === 'medium' ? 'amber' : 'slate'}>{fmtTime(e.timestamp)} · {e.description}</Badge>)}
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Security() {
  const scope = useScope();
  const db = useDb((s) => s.db);
  const change = useDb((s) => s.changeOwnPassword);
  const user = scope.user!;
  const acc = db.accounts[user.id];
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const mismatch = confirm && next !== confirm ? 'Lozinke se ne poklapaju' : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setError(null);
    if (!cur || !next || !confirm || mismatch) return;
    const res = change(cur, next);
    if (res) return setError(res);
    toast.success('Lozinka je promenjena', 'Sledeći put se prijavite novom lozinkom.');
    setCur('');
    setNext('');
    setConfirm('');
    setTouched(false);
  };
  const pwType = show ? 'text' : 'password';

  return (
    <div className="grid gap-5 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader title="Promena lozinke" icon={KeyRound} />
        <form onSubmit={submit} noValidate className="max-w-lg space-y-4">
          {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">{error}</div>}
          <Field label="Trenutna lozinka" error={touched && !cur ? 'Unesite trenutnu lozinku' : null}>
            <Input type={pwType} icon={Lock} autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
          </Field>
          <Field label="Nova lozinka" error={touched && !next ? 'Unesite novu lozinku' : null}>
            <Input type={pwType} icon={KeyRound} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <ul className="grid gap-1 text-xs sm:grid-cols-3">
            {PASSWORD_RULES.map((r) => {
              const ok = r.test(next);
              return <li key={r.id} className={cn('flex items-center gap-1.5', ok ? 'text-emerald-600' : 'text-slate-400')}>{ok ? <Check size={13} /> : <span className="mx-[3px] h-1.5 w-1.5 rounded-full bg-current" />}{r.label}</li>;
            })}
          </ul>
          <Field label="Potvrda nove lozinke" error={mismatch ?? (touched && !confirm ? 'Ponovite novu lozinku' : null)}>
            <Input type={pwType} icon={KeyRound} autoComplete="new-password" value={confirm} invalid={!!mismatch} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setShow(!show)} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
              {show ? <EyeOff size={14} /> : <Eye size={14} />} {show ? 'Sakrij lozinke' : 'Prikaži lozinke'}
            </button>
            <Button type="submit" variant="primary" icon={Check}>Promeni lozinku</Button>
          </div>
        </form>
      </Card>
      <Card>
        <CardHeader title="Podaci o prijavi" icon={ShieldCheck} />
        <KeyValue
          cols={1}
          items={[
            { label: 'Korisničko ime', value: user.email },
            { label: 'Uloga', value: ROLE_LABELS[user.role] },
            { label: 'Poslednja promena lozinke', value: acc?.passwordChangedAt ? fmtDateTime(acc.passwordChangedAt) : 'Nije menjana' },
            { label: 'Automatska odjava', value: `posle ${db.settings.sessionTimeoutMin} min neaktivnosti` },
          ]}
        />
      </Card>
    </div>
  );
}
