import { useRef, useState } from 'react';
import { Database, Download, Moon, Palette, Plus, RotateCcw, Route as RouteIcon, Settings, SlidersHorizontal, Sun, Trash2, Upload, Zap } from 'lucide-react';
import { Badge, Button, Card, CardHeader, Field, Input, PageHeader, Segmented, Select, Switch } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useScope } from '@/hooks/useScope';
import { recordKey } from '@/lib/seed';
import { useDb } from '@/store/db';
import { useSession } from '@/store/session';
import { toast } from '@/store/toast';
import { useResetDemo } from '@/hooks/useResetDemo';
import { TILE_LAYERS } from '@/components/map/FleetMap';
import { ROUTE_TYPE_LABELS } from '@/lib/labels';
import { downloadText } from '@/lib/export';
import { uid } from '@/lib/format';
import type { ClassificationRule, MapLayerKey, RouteType } from '@/types';

const CLASS_LABEL: Record<string, string> = { business: 'Poslovna lokacija', private: 'Privatna lokacija', none: 'Bez lokacije', any: 'Bilo koja' };

export function SettingsPage() {
  const scope = useScope();
  const db = useDb((s) => s.db);
  const update = useDb((s) => s.updateSettings);
  const upsert = useDb((s) => s.upsert);
  const remove = useDb((s) => s.remove);
  const theme = useSession((s) => s.theme);
  const setTheme = useSession((s) => s.setTheme);
  const reset = useResetDemo();
  const fileRef = useRef<HTMLInputElement>(null);
  const s = db.settings;
  const [cust, setCust] = useState(scope.customers[0]?.id ?? '');
  const [nr, setNr] = useState<{ from: ClassificationRule['from']; to: ClassificationRule['to']; result: RouteType }>({ from: 'private', to: 'business', result: 'business' });
  const rules = db.classificationRules.filter((r) => r.customerId === cust);
  const isSuper = scope.user?.role === 'superadmin';
  return (
    <PageContainer>
      <PageHeader icon={Settings} title="Podešavanja" subtitle={isSuper ? 'Sistemska podešavanja platforme' : 'Podešavanja naloga klijenta'} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader title="Izgled" icon={Palette} />
          <div className="space-y-4">
            <Field label="Tema"><Segmented value={theme} onChange={setTheme} options={[{ id: 'light', label: 'Svetla', icon: Sun }, { id: 'dark', label: 'Tamna', icon: Moon }]} /></Field>
            <Field label="Podrazumevana podloga mape"><Select value={s.defaultMapLayer} onChange={(e) => { update({ defaultMapLayer: e.target.value as MapLayerKey }); toast.success('Podloga mape sačuvana'); }}>{(Object.keys(TILE_LAYERS) as MapLayerKey[]).map((k) => <option key={k} value={k}>{TILE_LAYERS[k].label}</option>)}</Select></Field>
            <div className="text-xs text-slate-500">Jezik interfejsa: srpski (latinica) · format datuma DD.MM.YYYY HH:mm · metričke jedinice</div>
          </div>
        </Card>
        <Card>
          <CardHeader title="Praćenje u realnom vremenu" icon={Zap} />
          <div className="space-y-4">
            <Switch checked={s.liveSimulation} onChange={(v) => update({ liveSimulation: v })} label="Ažuriranje pozicija vozila uživo" />
            <Switch checked={s.alertSimulation} onChange={(v) => update({ alertSimulation: v })} label="Obaveštenja o alarmima u aplikaciji" />
            <p className="text-xs text-slate-500">Kada je ažuriranje isključeno, mapa prikazuje poslednje primljene pozicije, a novi alarmi se ne prikazuju u aplikaciji.</p>
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Pravila klasifikacije vožnji" subtitle="Tip vožnje se određuje na osnovu specijalnih lokacija polaska i dolaska" icon={RouteIcon} actions={scope.customers.length > 1 && <Select inputSize="sm" value={cust} onChange={(e) => setCust(e.target.value)} className="w-56!">{scope.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>} />
          <div className="mb-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
            Poslovne lokacije: <b>poslovna, kancelarija, magacin, lokacija kupca</b>. Privatne: <b>privatna</b>. Podrazumevano: privatna → privatna = privatna vožnja, poslovna → poslovna = poslovna vožnja, ostalo = neklasifikovano. Prilagođena pravila imaju prioritet; ručna klasifikacija pojedinačne vožnje ima najveći prioritet.
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {rules.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <Badge>{CLASS_LABEL[r.from]}</Badge><span className="text-slate-400">→</span><Badge>{CLASS_LABEL[r.to]}</Badge><span className="text-slate-400">=</span>
                <Badge tone={r.result === 'business' ? 'blue' : r.result === 'private' ? 'violet' : 'slate'}>{ROUTE_TYPE_LABELS[r.result]} vožnja</Badge>
                {r.builtIn ? <span className="ml-auto text-xs text-slate-400">ugrađeno pravilo</span> : (
                  <Button size="xs" variant="ghost" icon={Trash2} className="ml-auto text-red-600" onClick={() => remove('classificationRules', r.id, 'settings.manage', 'Obrisano pravilo klasifikacije') && toast.success('Pravilo obrisano', 'Klasifikacija vožnji je ponovo izračunata.')}>Ukloni</Button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700">
            <Field label="Polazak"><Select inputSize="sm" value={nr.from} onChange={(e) => setNr({ ...nr, from: e.target.value as ClassificationRule['from'] })}>{['business', 'private', 'none', 'any'].map((x) => <option key={x} value={x}>{CLASS_LABEL[x]}</option>)}</Select></Field>
            <Field label="Dolazak"><Select inputSize="sm" value={nr.to} onChange={(e) => setNr({ ...nr, to: e.target.value as ClassificationRule['to'] })}>{['business', 'private', 'none', 'any'].map((x) => <option key={x} value={x}>{CLASS_LABEL[x]}</option>)}</Select></Field>
            <Field label="Rezultat"><Select inputSize="sm" value={nr.result} onChange={(e) => setNr({ ...nr, result: e.target.value as RouteType })}>{(['business', 'private', 'unclassified'] as RouteType[]).map((x) => <option key={x} value={x}>{ROUTE_TYPE_LABELS[x]}</option>)}</Select></Field>
            <Button size="sm" variant="primary" icon={Plus} onClick={() => {
              const existing = rules.find((r) => !r.builtIn && r.from === nr.from && r.to === nr.to);
              const rule: ClassificationRule = { id: existing?.id ?? uid('cr'), customerId: cust, ...nr, builtIn: false };
              if (upsert('classificationRules', rule, 'settings.manage', `Pravilo klasifikacije: ${CLASS_LABEL[nr.from]} → ${CLASS_LABEL[nr.to]} = ${ROUTE_TYPE_LABELS[nr.result]}`)) toast.success('Pravilo sačuvano', 'Sve vožnje su automatski reklasifikovane.');
            }}>Dodaj / zameni pravilo</Button>
          </div>
        </Card>
        <Card>
          <CardHeader title="Podrazumevani pragovi" icon={SlidersHorizontal} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ograničenje brzine (km/h)"><Input type="number" value={s.defaultSpeedLimit} onChange={(e) => update({ defaultSpeedLimit: Number(e.target.value) })} /></Field>
            <Field label="Prag rada u leru (min)"><Input type="number" value={s.idleThresholdMin} onChange={(e) => update({ idleThresholdMin: Number(e.target.value) })} /></Field>
            {isSuper && <Field label="Naziv platforme"><Input value={s.platformName} onChange={(e) => update({ platformName: e.target.value })} /></Field>}
            {isSuper && <Field label="Istek sesije (min)"><Input type="number" value={s.sessionTimeoutMin} onChange={(e) => update({ sessionTimeoutMin: Number(e.target.value) })} /></Field>}
          </div>
        </Card>
        {isSuper && (
          <Card>
            <CardHeader title="Podaci i rezervne kopije" subtitle="Izvoz i uvoz konfiguracije platforme" icon={Database} />
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                {[['Vozila', db.vehicles.length], ['Lokacije', db.geofences.length], ['Obaveštenja', db.notifications.length]].map(([l, n]) => <div key={l as string} className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800/50"><div className="text-lg font-semibold">{n as number}</div><div className="text-slate-400">{l as string}</div></div>)}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" icon={Download} onClick={() => { downloadText(JSON.stringify(db, null, 2), `stfleet-backup-${new Date().toISOString().slice(0, 10)}.json`); toast.success('Rezervna kopija preuzeta'); }}>Izvezi JSON</Button>
                <Button variant="outline" icon={Upload} onClick={() => fileRef.current?.click()}>Uvezi JSON</Button>
                <Button variant="ghost" icon={RotateCcw} className="text-slate-500" onClick={reset}>Početno stanje</Button>
                <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const data = JSON.parse(await f.text());
                    if (!data.vehicles || !data.customers) throw new Error('Neispravan format');
                    const next = { ...db, ...data } as typeof db;
                    // imported dates are real dates: none of them moves when the demo day changes
                    const keys = [
                      ...(['vehicles', 'gpsDevices', 'inventory', 'maintenance', 'notifications', 'reportTemplates', 'activityLog'] as const).flatMap((k) => (next[k] as { id: string }[]).map((x) => recordKey(k, x.id))),
                      ...next.driverIdentifications.map((d) => recordKey('driverIdentifications', d.vehicleId)),
                    ];
                    useDb.setState({ db: next, touched: keys });
                    toast.success('Podaci uvezeni', f.name);
                  } catch (err) {
                    toast.error('Uvoz nije uspeo', String(err));
                  }
                  e.target.value = '';
                }} />
              </div>
            </div>
          </Card>
        )}
      </div>
    </PageContainer>
  );
}
