import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Car, Home, IdCard, MapPinned, Nfc, Pencil, Route as RouteIcon, ShieldCheck, Siren, UserCheck, UserX, Users } from 'lucide-react';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, KeyValue, ProgressBar } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope, useScopedRoutes } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { useUi } from '@/store/ui';
import { confirmDialog, toast } from '@/store/toast';
import { EmployeeFormModal } from './EmployeesPage';
import { GeofenceFormModal } from './GeofencesPage';
import { FleetMap, FitBounds, GeofenceLayer } from '@/components/map/FleetMap';
import { ROLE_LABELS, ROUTE_TYPE_LABELS, ROUTE_TYPE_TONE } from '@/lib/labels';
import { PERMISSION_LABELS, permissionsFor } from '@/lib/permissions';
import { fmtDate, fmtDateTime, fmtKm, fmtNum } from '@/lib/format';
import { EVENTS_BY_ROUTE } from '@/lib/seed';
import { fmtSchedule } from '@/lib/workHours';
import { DEMO_USERS } from '@/lib/seed';

export function EmployeeProfilePage() {
  const { id } = useParams();
  const scope = useScope();
  const lk = useLookups();
  const db = useDb((s) => s.db);
  const patch = useDb((s) => s.patch);
  const routes = useScopedRoutes();
  const nav = useNavigate();
  const setUi = useUi((s) => s.set);
  const selectRoute = useUi((s) => s.selectRoute);
  const [edit, setEdit] = useState(false);
  const [homeEdit, setHomeEdit] = useState(false);
  const e = scope.employees.find((x) => x.id === id);
  const mine = useMemo(() => routes.filter((r) => r.driverId === id).sort((a, b) => b.start.localeCompare(a.start)), [routes, id]);
  if (!e) return <PageContainer><EmptyState icon={Users} title="Zaposleni nije dostupan" description="Zaposleni ne postoji ili nije u vašem opsegu pristupa." action={<Button onClick={() => nav('/employees')}>Nazad</Button>} /></PageContainer>;
  const name = `${e.firstName} ${e.lastName}`;
  const canManage = scope.can('employees.manage');
  const canPrivate = scope.can('privateLocations.view');
  const home = e.homeGeofenceId ? db.geofences.find((g) => g.id === e.homeGeofenceId) ?? null : null;
  const rfid = e.rfidCardId ? db.inventory.find((i) => i.id === e.rfidCardId) : null;
  const vehicles = db.vehicles.filter((v) => v.defaultDriverId === e.id || db.driverIdentifications.some((i) => i.vehicleId === v.id && i.activeDriverId === e.id));
  const km = mine.reduce((s, r) => s + r.distanceKm, 0);
  const fuel = mine.reduce((s, r) => s + r.fuelUsed, 0);
  const events = mine.reduce((s, r) => s + (EVENTS_BY_ROUTE[r.id] ?? []).filter((x) => ['speeding', 'harsh_braking', 'harsh_acceleration', 'rpm'].includes(x.type)).length, 0);
  const score = Math.max(40, Math.round(100 - (events / Math.max(km / 100, 1)) * 6));
  const demoUser = DEMO_USERS.find((u) => u.employeeId === e.id);
  const perms = Array.from(permissionsFor(demoUser ?? { id: '', name, shortName: '', role: e.role, title: '', employeeId: e.id, customerIds: [e.customerId], avatarColor: '', description: '', email: e.email, passwordHash: '' }, e));
  const toggleStatus = async () => {
    const deactivate = e.status === 'active';
    if (deactivate && !(await confirmDialog({ title: `Deaktivirati nalog ${name}?`, description: 'Zaposleni neće moći da se prijavi; istorija vožnji ostaje sačuvana.', confirmLabel: 'Deaktiviraj' }))) return;
    if (patch('employees', e.id, { status: deactivate ? 'inactive' : 'active' }, 'employees.manage', `${deactivate ? 'Deaktiviran' : 'Aktiviran'} nalog ${name}`)) toast.success(deactivate ? 'Nalog deaktiviran' : 'Nalog aktiviran', name);
  };
  return (
    <PageContainer>
      <button onClick={() => nav('/employees')} className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} /> Zaposleni</button>
      <Card className="mb-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar name={name} size={64} color={e.status === 'active' ? '#2b7fff' : '#94a3b8'} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold text-primary">{name}</h1>
              <Badge tone="blue">{ROLE_LABELS[e.role]}</Badge>
              <Badge tone={e.status === 'active' ? 'green' : 'slate'} dot>{e.status === 'active' ? 'Aktivan' : 'Deaktiviran'}</Badge>
            </div>
            <div className="text-sm text-slate-500">{e.position} · {lk.customers.get(e.customerId)?.name}</div>
          </div>
          {canManage && (
            <div className="flex gap-2">
              <Button variant="outline" icon={e.status === 'active' ? UserX : UserCheck} onClick={toggleStatus}>{e.status === 'active' ? 'Deaktiviraj' : 'Aktiviraj'}</Button>
              <Button variant="primary" icon={Pencil} onClick={() => setEdit(true)}>Izmeni</Button>
            </div>
          )}
        </div>
      </Card>
      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Lični podaci i zaposlenje" icon={IdCard} />
          <KeyValue cols={3} items={[{ label: 'Email', value: e.email }, { label: 'Telefon', value: e.phone }, { label: 'Adresa', value: e.address || '—' }, { label: 'Datum rođenja', value: fmtDate(e.birthDate) }, { label: 'Zaposlen od', value: fmtDate(e.hiredAt) }, { label: 'Vozačke kategorije', value: e.licenseCategories.join(', ') }, { label: 'Radno vreme', value: fmtSchedule(e.workSchedule) }]} />
        </Card>
        <Card>
          <CardHeader title="Statistika vožnje" subtitle="Poslednjih 8 dana" icon={RouteIcon} />
          <div className="grid grid-cols-2 gap-3">
            <KeyValue cols={1} items={[{ label: 'Vožnji', value: mine.length }, { label: 'Pređeno', value: fmtKm(km, 0) }]} />
            <KeyValue cols={1} items={[{ label: 'Potrošeno goriva', value: `${fmtNum(fuel, 0)} L` }, { label: 'Prekršaji', value: events }]} />
          </div>
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs"><span className="text-slate-500">Ocena vožnje</span><b>{score}/100</b></div>
            <ProgressBar value={score} tone={score > 80 ? 'green' : score > 60 ? 'amber' : 'red'} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Uloga i prava" icon={ShieldCheck} />
          <div className="flex flex-wrap gap-1">{perms.map((p) => <Badge key={p} tone={e.extraPermissions.includes(p) ? 'violet' : 'blue'}>{PERMISSION_LABELS[p]}</Badge>)}</div>
          {e.extraPermissions.length > 0 && <p className="mt-2 text-xs text-violet-600">Ljubičasto: dodatna prava dodeljena pojedinačno</p>}
        </Card>
        <Card>
          <CardHeader title="Grupe i RFID" icon={Nfc} />
          <div className="mb-3 flex flex-wrap gap-1">{e.groupIds.map((g) => lk.groups.get(g)).filter(Boolean).map((g) => <Badge key={g!.id}><span className="mr-1 inline-block h-2 w-2 rounded-xs" style={{ background: g!.color }} />{g!.name}</Badge>)}</div>
          {rfid ? (
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <Nfc size={20} className="text-brand-600" />
              <div><div className="font-mono text-sm font-semibold">{rfid.identifier}</div><div className="text-xs text-slate-400">{String(rfid.attributes.format ?? '')}</div></div>
            </div>
          ) : <p className="text-xs text-slate-400">Nema dodeljenu RFID karticu.</p>}
        </Card>
        <Card>
          <CardHeader title="Dodeljena vozila" icon={Car} />
          <ul className="space-y-1.5">
            {vehicles.map((v) => (
              <li key={v.id}><button onClick={() => scope.can('garage.view') && nav(`/garage/vehicles/${v.id}`)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-primary_hover"><Car size={15} className="text-slate-400" /><b className="text-sm">{v.registration}</b><span className="text-xs text-slate-500">{v.name}</span>{v.defaultDriverId === e.id && <Badge className="ml-auto">podrazumevani</Badge>}</button></li>
            ))}
            {vehicles.length === 0 && <li className="text-xs text-slate-400">Nema dodeljenih vozila.</li>}
          </ul>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Poslednje vožnje" icon={RouteIcon} />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {mine.slice(0, 8).map((r) => (
              <li key={r.id}>
                <button
                  className="flex w-full items-center gap-3 py-2 text-left text-sm hover:bg-primary_hover/50"
                  onClick={() => {
                    setUi({ selectedVehicleIds: [r.vehicleId], reportPanelOpen: true, filters: { ...useUi.getState().filters, dateFrom: r.start.slice(0, 10), dateTo: r.start.slice(0, 10) } });
                    selectRoute(r.id);
                    nav(scope.can('tracking.view') ? '/map' : '/reports');
                  }}
                >
                  <b className="w-24">{lk.reg(r.vehicleId)}</b>
                  <span className="w-32 text-slate-500">{fmtDateTime(r.start)}</span>
                  <span className="flex-1 truncate">{r.startAddress} → {r.endAddress}</span>
                  <span className="tabular-nums">{fmtKm(r.distanceKm)}</span>
                  <Badge tone={ROUTE_TYPE_TONE[r.type]}>{ROUTE_TYPE_LABELS[r.type]}</Badge>
                  {r.eventCount > 0 && <Badge tone="amber" icon={Siren}>{r.eventCount}</Badge>}
                </button>
              </li>
            ))}
            {mine.length === 0 && <li className="py-6 text-center text-xs text-slate-400">Nema vožnji u izabranom periodu.</li>}
          </ul>
        </Card>
        {canPrivate && (
          <Card padded={false} className="overflow-hidden xl:col-span-1">
            <div className="p-5 pb-3">
              <CardHeader title="Privatna lokacija (kuća)" subtitle="Vidljivo samo ovlašćenim korisnicima" icon={Home} actions={scope.can('geofences.manage') && <Button size="sm" variant="outline" icon={MapPinned} onClick={() => setHomeEdit(true)}>{home ? 'Izmeni' : 'Dodeli'}</Button>} />
              {home && <div className="-mt-2 text-xs text-slate-500">{home.name} · {home.address}</div>}
            </div>
            <div className="h-56">
              {home ? (
                <FleetMap controls={false} center={home.polygon[0]} zoom={16}>
                  <GeofenceLayer geofences={[home]} />
                  <FitBounds points={home.polygon} nonce={home.id + home.polygon.length} maxZoom={17} />
                </FleetMap>
              ) : (
                <EmptyState icon={Home} title="Nije definisana" description="Dodelite privatnu geozonu da bi se vožnje do kuće automatski klasifikovale." />
              )}
            </div>
          </Card>
        )}
      </div>
      <EmployeeFormModal open={edit} employee={e} onClose={() => setEdit(false)} />
      <GeofenceFormModal open={homeEdit} geofence={home} onClose={() => setHomeEdit(false)} presetEmployeeId={e.id} presetType="private" />
    </PageContainer>
  );
}
