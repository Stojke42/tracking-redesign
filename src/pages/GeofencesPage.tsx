import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileBarChart, LogIn, LogOut, MapPinned, Pencil, Plus, Search, Trash2, Truck, X } from 'lucide-react';
import { Badge, Button, EmptyState, Field, Input, Modal, Select, Textarea, cn } from '@/components/ui';
import { FleetMap, FitBounds, GeofenceLayer, VehicleMarkers } from '@/components/map/FleetMap';
import { GeofenceEditor } from '@/components/map/GeofenceEditor';
import { useLookups, useScope, useScopedRoutes } from '@/hooks/useScope';
import { useDb } from '@/store/db';
import { useLive } from '@/store/live';
import { useUi } from '@/store/ui';
import { confirmDialog, toast } from '@/store/toast';
import { GEOFENCE_META, GEOFENCE_TYPES } from '@/lib/labels';
import { centroid, pointInPolygon, polygonAreaKm2, type LatLng } from '@/lib/geo';
import { fmtDateTime, fmtNum, matches, uid } from '@/lib/format';
import { ROUTE_POINTS } from '@/lib/seed';
import { geoClassOf } from '@/lib/classification';
import type { Geofence, GeofenceType } from '@/types';
import { presetRange } from '@/components/ui/forms';

export function GeofencesPage() {
  const scope = useScope();
  const lk = useLookups();
  const positions = useLive((s) => s.positions);
  const remove = useDb((s) => s.remove);
  const [q, setQ] = useState('');
  const [type, setType] = useState<'' | GeofenceType>('');
  const [selId, setSelId] = useState<string | null>(null);
  const [edit, setEdit] = useState<Geofence | null | 'new'>(null);
  const list = scope.geofences.filter((g) => matches(q, g.name, g.address) && (!type || g.type === type));
  const sel = scope.geofences.find((g) => g.id === selId) ?? null;
  const canManage = scope.can('geofences.manage');
  const inside = (g: Geofence) => scope.vehicles.filter((v) => scope.trackableVehicleIds.has(v.id) && positions[v.id] && pointInPolygon([positions[v.id].lat, positions[v.id].lng], g.polygon));
  const fitPts: LatLng[] = sel ? sel.polygon : list.flatMap((g) => g.polygon);

  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="flex max-h-[45vh] w-full shrink-0 flex-col border-b border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 md:max-h-none md:w-[360px] md:border-b-0 md:border-r">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h1 className="text-base font-semibold text-slate-900 dark:text-white">Specijalne lokacije</h1>
              <p className="text-[11px] text-slate-400">{scope.geofences.length} geozona · poligoni na mapi</p>
            </div>
            {canManage && <Button size="sm" variant="primary" icon={Plus} onClick={() => setEdit('new')}>Nova</Button>}
          </div>
          <div className="flex gap-2">
            <Input icon={Search} inputSize="sm" placeholder="Naziv ili adresa…" value={q} onChange={(e) => setQ(e.target.value)} />
            <Select inputSize="sm" value={type} onChange={(e) => setType(e.target.value as GeofenceType | '')} className="!w-36">
              <option value="">Svi tipovi</option>
              {GEOFENCE_TYPES.filter((t) => t !== 'private' || scope.can('privateLocations.view')).map((t) => <option key={t} value={t}>{GEOFENCE_META[t].label}</option>)}
            </Select>
          </div>
        </div>
        <ul className="thin-scroll flex-1 space-y-1 overflow-y-auto p-2">
          {list.length === 0 && <EmptyState icon={MapPinned} title="Nema lokacija" description="Promenite filter ili kreirajte novu specijalnu lokaciju." />}
          {list.map((g) => {
            const n = inside(g).length;
            return (
              <li key={g.id}>
                <button onClick={() => setSelId(g.id === selId ? null : g.id)} className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition', selId === g.id ? 'bg-brand-50 ring-1 ring-brand-200 dark:bg-brand-500/10 dark:ring-brand-500/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60')}>
                  <span className="h-8 w-8 shrink-0 rounded-lg border-2" style={{ borderColor: GEOFENCE_META[g.type].color, background: `${GEOFENCE_META[g.type].color}22` }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold text-slate-800 dark:text-slate-100">{g.name}</div>
                    <div className="truncate text-[11px] text-slate-500">{GEOFENCE_META[g.type].label} · {g.address}</div>
                  </div>
                  {n > 0 && <Badge tone="green" icon={Truck}>{n}</Badge>}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
      <div className="relative min-h-[360px] flex-1">
        <FleetMap toggles={['labels']} onFit={() => setSelId(null)}>
          <GeofenceLayer geofences={list} activeId={selId} onClick={(g) => setSelId(g.id)} />
          <VehicleMarkers vehicles={scope.vehicles.filter((v) => scope.trackableVehicleIds.has(v.id))} positions={positions} showLabels={false} />
          <FitBounds points={fitPts} nonce={`${selId}|${list.length}|${type}`} maxZoom={16} />
        </FleetMap>
        {sel && (
          <GeofenceDetailCard
            g={sel}
            insideNow={inside(sel)}
            onClose={() => setSelId(null)}
            onEdit={() => setEdit(sel)}
            onDelete={async () => {
              if (await confirmDialog({ title: `Obrisati „${sel.name}”?`, description: 'Lokacija će biti uklonjena sa mape, iz filtera i iz automatske klasifikacije vožnji.', confirmLabel: 'Obriši lokaciju' })) {
                if (remove('geofences', sel.id, 'geofences.manage', `Obrisana specijalna lokacija „${sel.name}”`)) {
                  toast.success('Lokacija obrisana');
                  setSelId(null);
                }
              }
            }}
            empName={lk.empName}
            canManage={canManage}
          />
        )}
      </div>
      <GeofenceFormModal open={edit !== null} geofence={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={(g) => setSelId(g.id)} />
    </div>
  );
}

function GeofenceDetailCard({ g, insideNow, onClose, onEdit, onDelete, empName, canManage }: { g: Geofence; insideNow: { id: string; registration: string }[]; onClose: () => void; onEdit: () => void; onDelete: () => void; empName: (id: string | null) => string; canManage: boolean }) {
  const routes = useScopedRoutes();
  const lk = useLookups();
  const nav = useNavigate();
  const setFilters = useUi((s) => s.setFilters);
  const setUi = useUi((s) => s.set);
  const stats = useMemo(() => {
    let through = 0, start = 0, end = 0;
    const transitions: { routeId: string; vehicleId: string; type: 'in' | 'out'; t: number }[] = [];
    for (const r of routes) {
      const pts = ROUTE_POINTS[r.id];
      if (!pts) continue;
      let prev = pointInPolygon([pts[0][1], pts[0][2]], g.polygon);
      let any = prev;
      const st = new Date(r.start).getTime();
      for (let i = 1; i < pts.length; i++) {
        const ins = pointInPolygon([pts[i][1], pts[i][2]], g.polygon);
        if (ins !== prev) transitions.push({ routeId: r.id, vehicleId: r.vehicleId, type: ins ? 'in' : 'out', t: st + pts[i][0] * 1000 });
        any = any || ins;
        prev = ins;
      }
      if (any) through++;
      if (pointInPolygon([r.startLat, r.startLng], g.polygon)) start++;
      if (pointInPolygon([r.endLat, r.endLng], g.polygon)) end++;
    }
    return { through, start, end, transitions: transitions.sort((a, b) => b.t - a.t) };
  }, [routes, g]);
  const area = polygonAreaKm2(g.polygon);
  const openReport = (mode: 'through' | 'start' | 'end') => {
    const r = presetRange('last7')!;
    setFilters({ geofenceId: g.id, geofenceMode: mode, dateFrom: r[0], dateTo: r[1] });
    setUi({ reportTab: 'routes', selectedRouteId: null, highlightRouteIds: [] });
    nav('/reports');
  };
  const cls = geoClassOf(g.type);
  return (
    <div className="absolute bottom-3 left-3 right-3 z-[600] max-h-[70%] animate-pop overflow-y-auto rounded-2xl border border-slate-200/80 bg-white shadow-panel dark:border-slate-700 dark:bg-slate-900 md:bottom-auto md:left-auto md:right-16 md:top-3 md:w-[380px]">
      <div className="flex items-start gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
        <span className="mt-0.5 h-9 w-9 shrink-0 rounded-lg border-2" style={{ borderColor: GEOFENCE_META[g.type].color, background: `${GEOFENCE_META[g.type].color}22` }} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-slate-900 dark:text-white">{g.name}</div>
          <div className="text-xs text-slate-500">{g.address}</div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            <Badge tone="blue">{GEOFENCE_META[g.type].label}</Badge>
            {cls && <Badge tone={cls === 'private' ? 'violet' : 'green'}>Klasifikacija: {cls === 'private' ? 'privatna' : 'poslovna'}</Badge>}
          </div>
        </div>
        <Button size="icon-sm" variant="ghost" icon={X} onClick={onClose} />
      </div>
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          {[['Prolazi kroz', stats.through, 'through'], ['Počinje u', stats.start, 'start'], ['Završava u', stats.end, 'end']].map(([l, n, m]) => (
            <button key={l as string} onClick={() => openReport(m as 'through')} className="rounded-xl bg-slate-50 p-2 hover:bg-brand-50 dark:bg-slate-800/60 dark:hover:bg-brand-500/10" title="Otvori u izveštaju">
              <div className="text-lg font-semibold text-slate-900 dark:text-white">{n as number}</div>
              <div className="text-[10px] text-slate-500">{l as string}</div>
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-500">
          Površina {area < 1 ? `${fmtNum(area * 1e6, 0)} m²` : `${fmtNum(area, 2)} km²`} · {g.polygon.length} tačaka
          {g.employeeId && <> · Zaposleni: <b>{empName(g.employeeId)}</b></>}
        </div>
        {g.description && <p className="text-[13px] text-slate-600 dark:text-slate-300">{g.description}</p>}
        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Trenutno u zoni ({insideNow.length})</div>
          <div className="flex flex-wrap gap-1">{insideNow.length ? insideNow.map((v) => <Badge key={v.id} tone="green">{v.registration}</Badge>) : <span className="text-xs text-slate-400">Nema vozila u zoni</span>}</div>
        </div>
        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Ulasci i izlasci</div>
          <ul className="max-h-40 space-y-1 overflow-y-auto">
            {stats.transitions.slice(0, 20).map((t, i) => (
              <li key={i} className="flex items-center gap-2 text-xs">
                {t.type === 'in' ? <LogIn size={13} className="text-brand-600" /> : <LogOut size={13} className="text-cyan-600" />}
                <b className="w-20">{lk.reg(t.vehicleId)}</b>
                <span className="text-slate-500">{t.type === 'in' ? 'ulazak' : 'izlazak'}</span>
                <span className="ml-auto tabular-nums text-slate-400">{fmtDateTime(t.t)}</span>
              </li>
            ))}
            {!stats.transitions.length && <li className="text-xs text-slate-400">Nema zabeleženih prolazaka u poslednjih 7 dana.</li>}
          </ul>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="primary" icon={FileBarChart} onClick={() => openReport('through')}>Vožnje kroz lokaciju</Button>
          {canManage && <Button size="sm" variant="outline" icon={Pencil} onClick={onEdit}>Izmeni</Button>}
          {canManage && <Button size="sm" variant="ghost" icon={Trash2} className="text-red-600" onClick={onDelete}>Obriši</Button>}
        </div>
      </div>
    </div>
  );
}

export function GeofenceFormModal({ open, geofence, onClose, onSaved, presetEmployeeId, presetType }: { open: boolean; geofence: Geofence | null; onClose: () => void; onSaved?: (g: Geofence) => void; presetEmployeeId?: string; presetType?: GeofenceType }) {
  const scope = useScope();
  const upsert = useDb((s) => s.upsert);
  const patch = useDb((s) => s.patch);
  const blank = (): Geofence => ({ id: '', customerId: scope.customers[0]?.id ?? '', name: '', type: presetType ?? 'business', polygon: [], employeeId: presetEmployeeId ?? null, description: '', address: '', createdAt: new Date().toISOString() });
  const [f, setF] = useState<Geofence>(geofence ?? blank());
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setF(geofence ?? blank());
      setTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, geofence?.id]);
  const errors = { name: !f.name.trim() ? 'Unesite naziv' : null, polygon: f.polygon.length < 3 ? 'Nacrtajte poligon sa najmanje 3 tačke' : null };
  const save = () => {
    setTouched(true);
    if (errors.name || errors.polygon) return;
    const c = centroid(f.polygon);
    const g: Geofence = { ...f, id: f.id || uid('gf'), address: f.address || `${c[0].toFixed(5)}, ${c[1].toFixed(5)}` };
    if (upsert('geofences', g, 'geofences.manage', `${geofence ? 'Izmenjena' : 'Kreirana'} specijalna lokacija „${g.name}”`)) {
      if (g.type === 'private' && g.employeeId) patch('employees', g.employeeId, { homeGeofenceId: g.id }, null);
      toast.success(geofence ? 'Lokacija je ažurirana' : 'Lokacija je kreirana', `${g.name} · ${GEOFENCE_META[g.type].label} · automatska klasifikacija vožnji je ažurirana`);
      onSaved?.(g);
      onClose();
    }
  };
  return (
    <Modal open={open} onClose={onClose} icon={MapPinned} size="2xl" title={geofence ? `Izmena lokacije: ${geofence.name}` : 'Nova specijalna lokacija'} subtitle="Nacrtajte poligon klikom na mapu, zatim unesite podatke" footer={<><Button variant="outline" onClick={onClose}>Otkaži</Button><Button variant="primary" onClick={save}>Sačuvaj lokaciju</Button></>}>
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div>
          <GeofenceEditor value={f.polygon} onChange={(p) => setF({ ...f, polygon: p })} color={GEOFENCE_META[f.type].color} others={scope.geofences.filter((g) => g.id !== f.id)} className="h-[440px]" fitKey={`${open}-${geofence?.id ?? 'new'}`} />
          {touched && errors.polygon && <div className="mt-1.5 text-xs text-red-600">{errors.polygon}</div>}
        </div>
        <div className="space-y-3">
          <Field label="Naziv" required error={touched ? errors.name : null}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="npr. Skladište kupca" /></Field>
          <Field label="Kategorija">
            <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as GeofenceType })}>
              {GEOFENCE_TYPES.filter((t) => t !== 'private' || scope.can('privateLocations.view')).map((t) => <option key={t} value={t}>{GEOFENCE_META[t].label}</option>)}
            </Select>
          </Field>
          <div className="flex flex-wrap gap-1">
            {GEOFENCE_TYPES.map((t) => <span key={t} className="inline-flex items-center gap-1 text-[10px] text-slate-500"><span className="h-2 w-2 rounded-full" style={{ background: GEOFENCE_META[t].color }} />{GEOFENCE_META[t].label}</span>)}
          </div>
          {scope.customers.length > 1 && (
            <Field label="Klijent">
              <Select value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })}>{scope.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            </Field>
          )}
          <Field label="Povezani zaposleni" hint={f.type === 'private' ? 'Privatna lokacija biće vidljiva samo ovlašćenim korisnicima' : 'Opciono'}>
            <Select value={f.employeeId ?? ''} onChange={(e) => setF({ ...f, employeeId: e.target.value || null })}>
              <option value="">— nema —</option>
              {scope.employees.filter((e) => e.customerId === f.customerId).map((e) => <option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>)}
            </Select>
          </Field>
          <Field label="Adresa"><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="Grad, ulica i broj" /></Field>
          <Field label="Opis"><Textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        </div>
      </div>
    </Modal>
  );
}
