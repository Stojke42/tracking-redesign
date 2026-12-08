import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { differenceInCalendarDays, startOfDay } from 'date-fns';
import type {
  ActivityLogEntry,
  Database,
  NotificationRecord,
  Permission,
  RouteType,
} from '@/types';
import { createSeedDb, DEMO_USERS, recordKey, shiftDb } from '@/lib/seed';
import { resolveUser, PASSWORD_RULES } from '@/lib/account';
import { sha256 } from '@/lib/auth';
import { computeScope } from '@/lib/scope';
import { uid } from '@/lib/format';
import { normalizeTires } from '@/lib/tires';
import { useSession } from './session';
import { toast } from './toast';

type Collections = {
  [K in keyof Database]: Database[K] extends Array<{ id: string }> ? K : never;
}[keyof Database];
type ItemOf<K extends Collections> = Database[K] extends Array<infer T> ? T : never;

interface GuardOpts {
  vehicleId?: string;
  customerId?: string;
  groupId?: string;
  employeeId?: string;
  /** The action changes the vehicle itself: refused for vehicles shared in from another company. */
  ownVehicle?: boolean;
  silent?: boolean;
}

interface DbState {
  db: Database;
  dataDay: string;
  /** Records whose dates the user (or the app, at a real moment) set: they are not moved when the demo day changes. */
  touched: string[];
  upsert: <K extends Collections>(key: K, item: ItemOf<K>, perm: Permission | null, log?: string) => boolean;
  remove: <K extends Collections>(key: K, id: string, perm: Permission | null, log?: string) => boolean;
  /** Adds many new records at once (spreadsheet import); records outside the user's scope are skipped. Returns how many were added. */
  importRecords: <K extends Collections>(key: K, items: ItemOf<K>[], perm: Permission, log: string) => number;
  patch: <K extends Collections>(key: K, id: string, partial: Partial<ItemOf<K>>, perm: Permission | null, log?: string) => boolean;
  moveVehicle: (vehicleId: string, groupId: string) => boolean;
  /** Shows the vehicle in one more group (a copy – the home group and owner stay the same); off = remove that extra group. */
  setVehicleInGroup: (vehicleId: string, groupId: string, on: boolean) => boolean;
  /** Deletes a group in one step: moves its vehicles, and removes it from employees, alarm rules and report templates. */
  deleteGroup: (groupId: string, targetGroupId: string | null) => boolean;
  /** Deletes a geofence and clears every reference to it (zone alarm rules, employees' home location). */
  deleteGeofence: (geofenceId: string) => boolean;
  /** Mounts a tire set on its vehicle (demounting the one that was on) or demounts it. */
  mountTireSet: (setId: string, mount: boolean) => boolean;
  /** Moves tires into a set, or takes them out of any set (setId null → stock). */
  moveTires: (tireIds: string[], setId: string | null) => boolean;
  /** Carries out a planned tire change: mounts the new set (the old one is demounted and stored at the service). */
  performTireChange: (changeId: string) => boolean;
  /** Sends the scheduled tire change to the employee responsible for the vehicle; returns their name. */
  notifyTireChange: (changeId: string) => string | null;
  assignDevice: (deviceId: string, vehicleId: string | null) => boolean;
  /**
   * Immobilizer command. 'block' arms it at once when the vehicle stands still and the device is online,
   * otherwise it is queued (pending) and applied by applyPendingBlock when the vehicle stops.
   */
  setImmobilizer: (vehicleId: string, action: 'block' | 'unblock' | 'cancel', canApplyNow: boolean) => 'blocked' | 'pending' | 'unblocked' | 'cancelled' | null;
  applyPendingBlock: (vehicleId: string) => void;
  identifyDriver: (vehicleId: string, employeeId: string | null, method?: 'rfid' | 'default') => void;
  setRouteType: (routeId: string, type: RouteType | null) => boolean;
  addNotifications: (n: Omit<NotificationRecord, 'id'>[]) => void;
  markRead: (ids: string[] | 'all') => void;
  log: (entityType: string, entityId: string, action: string, customerId?: string | null) => void;
  updateSettings: (s: Partial<Database['settings']>) => void;
  updateOwnProfile: (p: OwnProfilePatch) => boolean;
  changeOwnPassword: (current: string, next: string) => string | null;
  resetDemo: () => void;
}

export interface OwnProfilePatch {
  firstName?: string;
  lastName?: string;
  name?: string;
  phone?: string;
  address?: string;
  birthDate?: string;
}

const addTouched = (cur: string[], keys: string[]) => (keys.every((k) => cur.includes(k)) ? cur : [...new Set([...cur, ...keys])]);

const todayKey = () => startOfDay(new Date()).toISOString();

export function currentUser() {
  const id = useSession.getState().userId;
  return resolveUser(DEMO_USERS.find((u) => u.id === id) ?? null, useDb.getState().db);
}

/** Permission + data-scope enforcement for every mutation. */
export function guard(perm: Permission | null, opts: GuardOpts = {}): boolean {
  const user = currentUser();
  const scope = computeScope(useDb.getState().db, user, useSession.getState().activeCustomerId);
  const fail = (msg: string) => {
    if (!opts.silent) toast.error('Akcija nije dozvoljena', msg);
    return false;
  };
  if (!user) return fail('Niste prijavljeni.');
  if (perm && !scope.can(perm)) return fail('Vaša uloga nema potrebnu dozvolu za ovu akciju.');
  if (opts.vehicleId && !scope.vehicleIds.has(opts.vehicleId)) return fail('Vozilo nije u vašem opsegu pristupa.');
  if (opts.vehicleId && opts.ownVehicle && scope.sharedVehicleIds.has(opts.vehicleId)) return fail('Vozilo pripada drugoj kompaniji i podeljeno je samo za pregled.');
  if (opts.groupId && !scope.groupIds.has(opts.groupId) && user.role !== 'superadmin' && user.role !== 'customer_admin') return fail('Grupa nije u vašem opsegu pristupa.');
  if (opts.customerId && user.role !== 'superadmin' && !scope.customerIds.has(opts.customerId)) return fail('Klijent nije u vašem opsegu pristupa.');
  return true;
}

function scopeOptsFor(key: string, item: Record<string, unknown>): GuardOpts {
  const o: GuardOpts = {};
  if (typeof item.customerId === 'string') o.customerId = item.customerId;
  if (key === 'vehicles' && typeof item.groupId === 'string') o.groupId = item.groupId;
  if (key !== 'vehicles' && typeof item.vehicleId === 'string' && item.vehicleId) o.vehicleId = item.vehicleId;
  return o;
}

export const useDb = create<DbState>()(
  persist(
    (set, get) => ({
      db: createSeedDb(),
      dataDay: todayKey(),
      touched: [],

      upsert: (key, item, perm, logMsg) => {
        const it = item as unknown as { id: string } & Record<string, unknown>;
        if (perm && !guard(perm, scopeOptsFor(key, it))) return false;
        set((s) => {
          const arr = s.db[key] as unknown as { id: string }[];
          const exists = arr.some((x) => x.id === it.id);
          let next = exists ? arr.map((x) => (x.id === it.id ? it : x)) : [it, ...arr];
          if (key === 'inventory') next = normalizeTires(next as never, it.id, currentUser()?.name ?? '') as never;
          return { db: { ...s.db, [key]: next }, touched: addTouched(s.touched, [recordKey(key, it.id)]) };
        });
        if (logMsg) get().log(key, it.id, logMsg, (it.customerId as string) ?? null);
        return true;
      },
      importRecords: (key, items, perm, logMsg) => {
        const all = items as unknown as ({ id: string } & Record<string, unknown>)[];
        const ok = all.filter((it) => guard(perm, { ...scopeOptsFor(key, it), silent: true }));
        if (!ok.length) {
          if (all[0]) guard(perm, scopeOptsFor(key, all[0]));
          return 0;
        }
        set((s) => ({
          db: { ...s.db, [key]: [...ok, ...(s.db[key] as unknown as { id: string }[])] },
          touched: addTouched(s.touched, ok.map((it) => recordKey(key, it.id))),
        }));
        const customers = [...new Set(ok.map((it) => it.customerId as string))];
        get().log(key, ok[0].id, `${logMsg} (${ok.length})`, customers.length === 1 ? customers[0] : null);
        return ok.length;
      },
      remove: (key, id, perm, logMsg) => {
        const arr = get().db[key] as unknown as ({ id: string } & Record<string, unknown>)[];
        const it = arr.find((x) => x.id === id);
        if (!it) return false;
        if (perm && !guard(perm, scopeOptsFor(key, it))) return false;
        set((s) => {
          let next = (s.db[key] as unknown as { id: string }[]).filter((x) => x.id !== id);
          if (key === 'inventory') next = normalizeTires(next as never) as never;
          return { db: { ...s.db, [key]: next } };
        });
        if (logMsg) get().log(key, id, logMsg, (it.customerId as string) ?? null);
        return true;
      },
      patch: (key, id, partial, perm, logMsg) => {
        const arr = get().db[key] as unknown as ({ id: string } & Record<string, unknown>)[];
        const it = arr.find((x) => x.id === id);
        if (!it) return false;
        if (perm && !guard(perm, scopeOptsFor(key, it))) return false;
        return get().upsert(key, { ...it, ...partial } as never, null, logMsg);
      },

      moveVehicle: (vehicleId, groupId) => {
        const { db } = get();
        const v = db.vehicles.find((x) => x.id === vehicleId);
        const g = db.groups.find((x) => x.id === groupId);
        if (!v || !g) return false;
        if (!guard('groups.manage', { vehicleId, groupId, ownVehicle: true })) return false;
        if (v.customerId !== g.customerId) {
          toast.error('Premeštanje nije moguće', 'Vozilo i grupa moraju pripadati istom klijentu.');
          return false;
        }
        const from = db.groups.find((x) => x.id === v.groupId);
        // a moved vehicle leaves the old group's visibility matrix (in the new group everyone sees it by default)
        const dropExcl = (gr: (typeof db.groups)[number]) =>
          gr.id === v.groupId && gr.vehicleExclusions
            ? { ...gr, vehicleExclusions: Object.fromEntries(Object.entries(gr.vehicleExclusions).map(([e, ids]) => [e, ids.filter((x) => x !== vehicleId)]).filter(([, ids]) => ids.length)) }
            : gr;
        // moving into a group it was already shared into: that group becomes its home group
        set((s) => ({ db: { ...s.db, vehicles: s.db.vehicles.map((x) => (x.id === vehicleId ? { ...x, groupId, ...(x.sharedGroupIds ? { sharedGroupIds: x.sharedGroupIds.filter((g) => g !== groupId) } : {}) } : x)), groups: s.db.groups.map(dropExcl) } }));
        get().log('vehicle', vehicleId, `Vozilo ${v.registration} premešteno iz grupe ${from?.name ?? '—'} u grupu ${g.name}`, v.customerId);
        return true;
      },

      setVehicleInGroup: (vehicleId, groupId, on) => {
        const { db } = get();
        const v = db.vehicles.find((x) => x.id === vehicleId);
        const g = db.groups.find((x) => x.id === groupId);
        if (!v || !g) return false;
        if (!guard('groups.manage', { vehicleId, groupId, ownVehicle: true })) return false;
        if (groupId === v.groupId) {
          if (!on) toast.error('Uklanjanje nije moguće', 'Ovo je glavna grupa vozila – premestite vozilo u drugu grupu.');
          return on;
        }
        const user = currentUser();
        if (on && g.customerId !== v.customerId && user?.role !== 'superadmin') {
          toast.error('Kopiranje nije moguće', 'Vozilo može da se doda u grupu druge kompanije samo preko SuperAdmin naloga.');
          return false;
        }
        const cur = v.sharedGroupIds ?? [];
        if (on === cur.includes(groupId)) return true;
        const next = on ? [...cur, groupId] : cur.filter((x) => x !== groupId);
        const dropExcl = (gr: (typeof db.groups)[number]) =>
          !on && gr.id === groupId && gr.vehicleExclusions
            ? { ...gr, vehicleExclusions: Object.fromEntries(Object.entries(gr.vehicleExclusions).map(([e, ids]) => [e, ids.filter((x) => x !== vehicleId)]).filter(([, ids]) => ids.length)) }
            : gr;
        set((s) => ({
          db: {
            ...s.db,
            vehicles: s.db.vehicles.map((x) => {
              if (x.id !== vehicleId) return x;
              const { sharedGroupIds: _s, ...rest } = x;
              void _s;
              return next.length ? { ...rest, sharedGroupIds: next } : rest;
            }),
            groups: s.db.groups.map(dropExcl),
          },
        }));
        get().log('vehicle', vehicleId, on ? `Vozilo ${v.registration} dodato i u grupu ${g.name}` : `Vozilo ${v.registration} uklonjeno iz grupe ${g.name} (ostaje u glavnoj grupi)`, v.customerId);
        return true;
      },

      deleteGroup: (groupId, targetGroupId) => {
        const { db } = get();
        const g = db.groups.find((x) => x.id === groupId);
        if (!g) return false;
        // every check runs before anything changes, so a refused delete leaves the data as it was
        if (!guard('groups.manage', { customerId: g.customerId, groupId })) return false;
        const vs = db.vehicles.filter((v) => v.groupId === groupId);
        const target = targetGroupId ? db.groups.find((x) => x.id === targetGroupId) : null;
        if (vs.length && (!target || target.id === groupId)) {
          toast.error('Brisanje nije moguće', 'Izaberite grupu u koju će vozila biti premeštena.');
          return false;
        }
        if (target && (target.customerId !== g.customerId || !guard('groups.manage', { groupId: target.id }))) {
          if (target.customerId !== g.customerId) toast.error('Brisanje nije moguće', 'Vozila mogu biti premeštena samo u grupu istog klijenta.');
          return false;
        }
        const drop = (ids: string[]) => ids.filter((x) => x !== groupId);
        // an empty target list means "all vehicles": a rule or report that only targeted this group is switched off instead
        const unlink = <T extends { groupIds: string[]; vehicleIds: string[]; enabled: boolean }>(x: T): T => {
          if (!x.groupIds.includes(groupId)) return x;
          const groupIds = drop(x.groupIds);
          return { ...x, groupIds, enabled: x.enabled && (groupIds.length > 0 || x.vehicleIds.length > 0) };
        };
        set((s) => ({
          db: {
            ...s.db,
            groups: s.db.groups.filter((x) => x.id !== groupId),
            vehicles: s.db.vehicles.map((v) => {
              let x = target && v.groupId === groupId ? { ...v, groupId: target.id } : v;
              if (x.sharedGroupIds?.includes(groupId) || (target && x.sharedGroupIds?.includes(target.id) && x.groupId === target.id))
                x = { ...x, sharedGroupIds: x.sharedGroupIds!.filter((g) => g !== groupId && g !== x.groupId) };
              return x;
            }),
            employees: s.db.employees.map((e) => (e.groupIds.includes(groupId) ? { ...e, groupIds: drop(e.groupIds) } : e)),
            alerts: s.db.alerts.map(unlink),
            reportTemplates: s.db.reportTemplates.map(unlink),
          },
        }));
        get().log('groups', groupId, `Obrisana grupa „${g.name}”${vs.length && target ? ` (${vs.length} vozila premešteno u ${target.name})` : ''}`, g.customerId);
        return true;
      },

      deleteGeofence: (geofenceId) => {
        const { db } = get();
        const gf = db.geofences.find((x) => x.id === geofenceId);
        if (!gf) return false;
        if (!guard('geofences.manage', { customerId: gf.customerId })) return false;
        set((s) => ({
          db: {
            ...s.db,
            geofences: s.db.geofences.filter((x) => x.id !== geofenceId),
            // a zone rule without its zone cannot fire: switch it off and let the user pick a new zone
            alerts: s.db.alerts.map((a) => (a.geofenceId === geofenceId ? { ...a, geofenceId: null, enabled: false } : a)),
            employees: s.db.employees.map((e) => (e.homeGeofenceId === geofenceId ? { ...e, homeGeofenceId: null } : e)),
          },
        }));
        get().log('geofences', geofenceId, `Obrisana specijalna lokacija „${gf.name}”`, gf.customerId);
        return true;
      },

      mountTireSet: (setId, mount) => {
        const set = get().db.inventory.find((i) => i.id === setId && i.category === 'tire_sets');
        if (!set) return false;
        if (mount && !set.vehicleId) { toast.error('Komplet nije vezan za vozilo', 'Najpre povežite komplet sa vozilom.'); return false; }
        if (!guard('garage.manage', { customerId: set.customerId, ...(set.vehicleId ? { vehicleId: set.vehicleId } : {}) })) return false;
        const db = get().db;
        const reg = db.vehicles.find((v) => v.id === set.vehicleId)?.registration ?? '';
        const prev = mount ? db.inventory.find((i) => i.category === 'tire_sets' && i.status === 'mounted' && i.vehicleId === set.vehicleId && i.id !== set.id) : null;
        const now = new Date().toISOString();
        const user = currentUser()?.name ?? '';
        const next = {
          ...set,
          status: mount ? 'mounted' : 'stored',
          attributes: mount ? { ...set.attributes, storage: '' } : set.attributes,
          history: [...set.history, { date: now, action: mount ? ('mounted' as const) : ('demounted' as const), vehicleId: set.vehicleId, note: mount ? `Montiran na vozilo ${reg}` : `Demontiran sa vozila ${reg}`, user }],
        };
        get().upsert('inventory', next, null, mount ? `Komplet „${set.name}” montiran na ${reg}${prev ? ` (demontiran „${prev.name}”)` : ''}` : `Komplet „${set.name}” demontiran sa ${reg}`);
        return true;
      },

      performTireChange: (changeId) => {
        const db = get().db;
        const c = db.tireChanges.find((x) => x.id === changeId);
        if (!c || c.status !== 'planned') return false;
        if (!guard('garage.manage', { vehicleId: c.vehicleId })) return false;
        const v = db.vehicles.find((x) => x.id === c.vehicleId);
        const to = db.inventory.find((i) => i.id === c.toSetId && i.category === 'tire_sets');
        if (!v || !to) { toast.error('Zamena nije moguća', 'Izaberite komplet koji se montira.'); return false; }
        if (to.customerId !== v.customerId) { toast.error('Zamena nije moguća', 'Komplet pripada drugom klijentu.'); return false; }
        const provider = db.serviceProviders.find((p) => p.id === c.providerId);
        const user = currentUser()?.name ?? '';
        const now = new Date().toISOString();
        // a set that is not linked to this vehicle yet is linked first
        if (to.vehicleId !== v.id) {
          get().upsert('inventory', { ...to, vehicleId: v.id, status: 'stored', history: [...to.history, { date: now, action: 'assigned', vehicleId: v.id, note: `Komplet vezan za vozilo ${v.registration} (zamena guma)`, user }] }, null);
        }
        if (to.status !== 'mounted' || to.vehicleId !== v.id) get().mountTireSet(to.id, true);
        // the set taken off stays at the service (storage = service name)
        const from = get().db.inventory.find((i) => i.id === c.fromSetId && i.category === 'tire_sets');
        if (from && from.id !== to.id && provider) {
          get().upsert('inventory', { ...from, attributes: { ...from.attributes, storage: provider.name } }, null);
        }
        set((s) => ({
          db: { ...s.db, tireChanges: s.db.tireChanges.map((x) => (x.id === changeId ? { ...x, status: 'done' as const, completedAt: now, completedBy: user, fromSetId: x.fromSetId ?? from?.id ?? null } : x)) },
          touched: addTouched(s.touched, [recordKey('tireChanges', changeId)]),
        }));
        get().log('tireChanges', changeId, `Zamena guma na vozilu ${v.registration}: montiran „${to.name}”${from ? `, skinut „${from.name}”` : ''}${provider ? ` – ${provider.name}` : ''}`, v.customerId);
        return true;
      },

      notifyTireChange: (changeId) => {
        const db = get().db;
        const c = db.tireChanges.find((x) => x.id === changeId);
        if (!c) return null;
        if (!guard('garage.manage', { vehicleId: c.vehicleId })) return null;
        const v = db.vehicles.find((x) => x.id === c.vehicleId);
        const emp = db.employees.find((e) => e.id === v?.defaultDriverId);
        if (!v || !emp) { toast.error('Obaveštenje nije poslato', 'Vozilo nema zaduženog zaposlenog (podrazumevanog vozača).'); return null; }
        if (!c.scheduledAt) { toast.error('Obaveštenje nije poslato', 'Najpre unesite datum i vreme zamene.'); return null; }
        const provider = db.serviceProviders.find((p) => p.id === c.providerId);
        const to = db.inventory.find((i) => i.id === c.toSetId);
        const when = new Date(c.scheduledAt).toLocaleString('sr-Latn-RS', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        const now = new Date().toISOString();
        get().addNotifications([
          {
            customerId: v.customerId, timestamp: now, type: 'maintenance', category: 'tire_change', ruleId: null, vehicleId: v.id, severity: 'low',
            title: `Zakazana zamena guma – ${v.registration}`,
            message: `${emp.firstName}, zamena guma na vozilu ${v.registration} zakazana je za ${when}${provider ? ` u servisu ${provider.name}${provider.address ? `, ${provider.address}, ${provider.city}` : ''}${provider.phone ? ` (tel. ${provider.phone})` : ''}` : ''}.${to ? ` Montira se: ${to.name}.` : ''}`,
            channel: 'email', recipients: [emp.email], status: 'delivered', read: false, link: '/garage/tire_sets?tab=changes',
          },
        ]);
        set((s) => ({
          db: { ...s.db, tireChanges: s.db.tireChanges.map((x) => (x.id === changeId ? { ...x, notifiedAt: now, notifiedEmployeeId: emp.id } : x)) },
          touched: addTouched(s.touched, [recordKey('tireChanges', changeId)]),
        }));
        get().log('tireChanges', changeId, `Poslato obaveštenje o zameni guma (${v.registration}) zaposlenom ${emp.firstName} ${emp.lastName}`, v.customerId);
        return `${emp.firstName} ${emp.lastName}`;
      },

      moveTires: (tireIds, setId) => {
        const db = get().db;
        const ts = setId ? db.inventory.find((i) => i.id === setId && i.category === 'tire_sets') : null;
        if (setId && !ts) return false;
        if (!guard('garage.manage', ts ? { customerId: ts.customerId } : {})) return false;
        const ids = new Set(tireIds);
        const now = new Date().toISOString();
        const user = currentUser()?.name ?? '';
        const nameOf = (id: string | null | undefined) => db.inventory.find((i) => i.id === id)?.name ?? '';
        const inv = db.inventory.map((i) => {
          if (!ids.has(i.id) || i.category !== 'tires' || (i.setId ?? null) === setId) return i;
          const note = setId ? `Premeštena u komplet „${ts!.name}”` : `Izvađena iz kompleta „${nameOf(i.setId)}” – na lager`;
          return { ...i, setId, status: setId ? i.status : i.status === 'disposed' ? 'disposed' : 'stock', history: [...i.history, { date: now, action: setId ? ('assigned' as const) : ('unassigned' as const), vehicleId: ts?.vehicleId ?? null, note, user }] };
        });
        const keys = inv.filter((i, n) => i !== db.inventory[n]).map((i) => recordKey('inventory', i.id));
        set((s) => ({ db: { ...s.db, inventory: normalizeTires(inv, undefined, user) }, touched: addTouched(s.touched, keys) }));
        get().log('inventory', setId ?? tireIds[0], setId ? `${tireIds.length} gum(a) premešteno u komplet „${ts!.name}”` : `${tireIds.length} gum(a) vraćeno na lager`, ts?.customerId ?? null);
        return true;
      },

      assignDevice: (deviceId, vehicleId) => {
        const { db } = get();
        const dev = db.gpsDevices.find((d) => d.id === deviceId);
        if (!dev) return false;
        if (!guard('devices.manage', { customerId: dev.customerId })) return false;
        const vehicle = vehicleId ? db.vehicles.find((v) => v.id === vehicleId) : null;
        if (vehicle && vehicle.customerId !== dev.customerId) {
          toast.error('Dodela nije moguća', 'Uređaj i vozilo moraju pripadati istom klijentu.');
          return false;
        }
        set((s) => {
          let devices = s.db.gpsDevices.map((d) => ({ ...d }));
          let vehicles = s.db.vehicles.map((v) => ({ ...v }));
          const d = devices.find((x) => x.id === deviceId)!;
          // detach device from its previous vehicle
          if (d.vehicleId) vehicles = vehicles.map((v) => (v.id === d.vehicleId ? { ...v, gpsDeviceId: null } : v));
          if (vehicleId) {
            const target = vehicles.find((v) => v.id === vehicleId)!;
            // previous primary device of the target vehicle goes back to stock
            if (target.gpsDeviceId && target.gpsDeviceId !== deviceId)
              devices = devices.map((x) => (x.id === target.gpsDeviceId ? { ...x, vehicleId: null, status: 'stock' as const } : x));
            target.gpsDeviceId = deviceId;
            d.vehicleId = vehicleId;
            d.status = 'online';
            d.installedAt = new Date().toISOString();
          } else {
            d.vehicleId = null;
            d.status = 'stock';
          }
          let idents = s.db.driverIdentifications;
          if (vehicleId && !idents.some((i) => i.vehicleId === vehicleId)) {
            const v = vehicles.find((x) => x.id === vehicleId)!;
            idents = [...idents, { vehicleId, activeDriverId: v.defaultDriverId, method: 'default', identifiedAt: new Date().toISOString() }];
          }
          return {
            db: { ...s.db, gpsDevices: devices, vehicles, driverIdentifications: idents },
            touched: addTouched(s.touched, [recordKey('gpsDevices', deviceId), ...(vehicleId ? [recordKey('driverIdentifications', vehicleId)] : [])]),
          };
        });
        get().log(
          'gps_device',
          deviceId,
          vehicle ? `GPS uređaj ${dev.imei} dodeljen vozilu ${vehicle.registration}` : `GPS uređaj ${dev.imei} uklonjen sa vozila i vraćen na lager`,
          dev.customerId,
        );
        if (vehicle) get().log('vehicle', vehicle.id, `Dodeljen GPS uređaj ${dev.model} (IMEI ${dev.imei})`, dev.customerId);
        return true;
      },

      setImmobilizer: (vehicleId, action, canApplyNow) => {
        const v = get().db.vehicles.find((x) => x.id === vehicleId);
        if (!v) return null;
        if (!guard('vehicles.immobilize', { vehicleId, ownVehicle: true })) return null;
        if (!v.immobilizer) {
          toast.error('Komanda nije moguća', `Vozilo ${v.registration} nema ugrađen imobilizator.`);
          return null;
        }
        if (action === 'block' && !v.gpsDeviceId) {
          toast.error('Komanda nije moguća', `Vozilo ${v.registration} nema GPS uređaj preko kog se šalje komanda.`);
          return null;
        }
        const by = currentUser()?.name ?? '';
        const at = new Date().toISOString();
        const result = action === 'block' ? (canApplyNow ? 'blocked' : 'pending') : action === 'unblock' ? 'unblocked' : 'cancelled';
        const patch =
          result === 'blocked' ? { immobilizerActive: true, immobilizerPending: false }
          : result === 'pending' ? { immobilizerPending: true }
          : result === 'unblocked' ? { immobilizerActive: false, immobilizerPending: false }
          : { immobilizerPending: false };
        set((s) => ({
          db: { ...s.db, vehicles: s.db.vehicles.map((x) => (x.id === vehicleId ? { ...x, ...patch, immobilizerChangedAt: at, immobilizerChangedBy: by } : x)) },
          touched: addTouched(s.touched, [recordKey('vehicles', vehicleId)]),
        }));
        const msg = {
          blocked: `Imobilizator aktiviran – vozilo ${v.registration} blokirano (DOUT1 uključen)`,
          pending: `Zatražena blokada vozila ${v.registration} – čeka da se vozilo zaustavi`,
          unblocked: `Imobilizator deaktiviran – vozilo ${v.registration} odblokirano`,
          cancelled: `Otkazana blokada vozila ${v.registration} na čekanju`,
        }[result];
        get().log('vehicle', vehicleId, msg, v.customerId);
        return result;
      },
      applyPendingBlock: (vehicleId) => {
        const v = get().db.vehicles.find((x) => x.id === vehicleId);
        if (!v?.immobilizerPending) return;
        set((s) => ({
          db: { ...s.db, vehicles: s.db.vehicles.map((x) => (x.id === vehicleId ? { ...x, immobilizerActive: true, immobilizerPending: false, immobilizerChangedAt: new Date().toISOString() } : x)) },
          touched: addTouched(s.touched, [recordKey('vehicles', vehicleId)]),
        }));
        get().log('vehicle', vehicleId, `Vozilo ${v.registration} se zaustavilo – imobilizator aktiviran (blokada na čekanju izvršena)`, v.customerId);
        get().addNotifications([
          {
            customerId: v.customerId, timestamp: new Date().toISOString(), type: 'system', category: 'immobilizer', ruleId: null, vehicleId,
            severity: 'medium', title: `Vozilo ${v.registration} je blokirano`, message: 'Vozilo se zaustavilo i imobilizator je aktiviran. Paljenje motora je onemogućeno.',
            channel: 'app', recipients: [], status: 'delivered', read: false, link: `/garage/vehicles/${vehicleId}`,
          },
        ]);
      },

      identifyDriver: (vehicleId, employeeId, method = 'rfid') => {
        set((s) => {
          const others = s.db.driverIdentifications.filter((d) => d.vehicleId !== vehicleId);
          return {
            db: { ...s.db, driverIdentifications: [...others, { vehicleId, activeDriverId: employeeId, method, identifiedAt: new Date().toISOString() }] },
            touched: addTouched(s.touched, [recordKey('driverIdentifications', vehicleId)]),
          };
        });
        const db = get().db;
        const v = db.vehicles.find((x) => x.id === vehicleId);
        const e = db.employees.find((x) => x.id === employeeId);
        get().log('vehicle', vehicleId, e ? `RFID identifikacija vozača: ${e.firstName} ${e.lastName}` : 'Vozač odjavljen sa vozila', v?.customerId);
      },

      setRouteType: (routeId, type) => {
        if (!guard('vehicles.edit')) return false;
        set((s) => {
          const o = { ...s.db.routeTypeOverrides };
          if (type) o[routeId] = type;
          else delete o[routeId];
          return { db: { ...s.db, routeTypeOverrides: o } };
        });
        return true;
      },

      addNotifications: (list) =>
        set((s) => ({ db: { ...s.db, notifications: [...list.map((n) => ({ ...n, id: uid('n') })), ...s.db.notifications].slice(0, 600) } })),
      markRead: (ids) =>
        set((s) => ({ db: { ...s.db, notifications: s.db.notifications.map((n) => (ids === 'all' || ids.includes(n.id) ? { ...n, read: true } : n)) } })),

      log: (entityType, entityId, action, customerId = null) => {
        const user = currentUser();
        const entry: ActivityLogEntry = { id: uid('al'), timestamp: new Date().toISOString(), userName: user?.name ?? 'Sistem', customerId: customerId ?? null, entityType, entityId, action };
        set((s) => ({ db: { ...s.db, activityLog: [entry, ...s.db.activityLog].slice(0, 500) } }));
      },

      updateSettings: (p) => set((s) => ({ db: { ...s.db, settings: { ...s.db.settings, ...p } } })),

      // Self-service: a user may only change their own basic data (never role, groups, email or permissions).
      updateOwnProfile: (p) => {
        const user = currentUser();
        if (!user) return guard(null);
        const now = new Date().toISOString();
        const phone = p.phone?.trim();
        if (user.employeeId) {
          const emp = get().db.employees.find((e) => e.id === user.employeeId);
          if (!emp) return false;
          const next = {
            ...emp,
            ...(p.firstName !== undefined && { firstName: p.firstName.trim() }),
            ...(p.lastName !== undefined && { lastName: p.lastName.trim() }),
            ...(phone !== undefined && { phone }),
            ...(p.address !== undefined && { address: p.address.trim() }),
            ...(p.birthDate !== undefined && { birthDate: p.birthDate }),
          };
          set((s) => ({ db: { ...s.db, employees: s.db.employees.map((e) => (e.id === emp.id ? next : e)) } }));
          get().log('employees', emp.id, 'Izmenjeni lični podaci (moj profil)', emp.customerId);
        } else {
          set((s) => ({
            db: {
              ...s.db,
              accounts: { ...s.db.accounts, [user.id]: { ...s.db.accounts[user.id], ...(p.name !== undefined && { name: p.name.trim() }), ...(phone !== undefined && { phone }), updatedAt: now } },
            },
          }));
          get().log('accounts', user.id, 'Izmenjeni lični podaci (moj profil)', null);
        }
        return true;
      },
      changeOwnPassword: (current, next) => {
        const user = currentUser();
        if (!user) return 'Niste prijavljeni.';
        const acc = get().db.accounts[user.id];
        if (sha256(current) !== (acc?.passwordHash || user.passwordHash)) return 'Trenutna lozinka nije ispravna.';
        const failed = PASSWORD_RULES.find((r) => !r.test(next));
        if (failed) return `Nova lozinka ne ispunjava uslov: ${failed.label.toLowerCase()}.`;
        if (next === current) return 'Nova lozinka mora biti različita od trenutne.';
        const now = new Date().toISOString();
        set((s) => ({ db: { ...s.db, accounts: { ...s.db.accounts, [user.id]: { ...s.db.accounts[user.id], passwordHash: sha256(next), passwordChangedAt: now } } } }));
        get().log('accounts', user.id, 'Promenjena lozinka', null);
        return null;
      },

      resetDemo: () => set({ db: createSeedDb(), dataDay: todayKey(), touched: [] }),
    }),
    {
      name: 'stfleet-db-v2',
      version: 7,
      // v2: add records introduced later in the seed (e.g. Nikola's employee record, vehicle and RFID card)
      // v3: tires are listed individually and grouped into sets – old seed tires/sets are replaced
      // v4: purchase prices / inspection costs on seed inventory, GPS devices on stock and in repair
      // v5: employees' working hours
      // v6: vehicle immobilizer (installed / armed)
      // v7: service provider registry, tire changes; service/defect/PP/branding records point to the registry
      migrate: (persisted, version) => {
        const p = persisted as Partial<DbState> | undefined;
        if (!p?.db || version >= 7) return p as DbState;
        // seed is dated to today; align it with the persisted data day (merge shifts everything afterwards)
        const seed = p.dataDay ? shiftDb(createSeedDb(), differenceInCalendarDays(new Date(p.dataDay), new Date(todayKey()))) : createSeedDb();
        const add = <T,>(cur: T[] = [], fresh: T[], key: (x: T) => string) => {
          const have = new Set(cur.map(key));
          return [...cur, ...fresh.filter((x) => !have.has(key(x)))];
        };
        const db = p.db;
        const byId = (x: { id: string }) => x.id;
        db.employees = add(db.employees, seed.employees, byId);
        if (version < 5) {
          const ws = new Map(seed.employees.map((e) => [e.id, e.workSchedule]));
          db.employees = db.employees.map((e) => (e.workSchedule === undefined ? { ...e, workSchedule: ws.get(e.id) ?? null } : e));
        }
        db.vehicles = add(db.vehicles, seed.vehicles, byId);
        if (version < 6) {
          const sv = new Map(seed.vehicles.map((v) => [v.id, v]));
          db.vehicles = db.vehicles.map((v) => (v.immobilizer === undefined ? { ...v, immobilizer: sv.get(v.id)?.immobilizer ?? false, immobilizerActive: sv.get(v.id)?.immobilizerActive ?? false } : v));
        }
        db.gpsDevices = add(db.gpsDevices, seed.gpsDevices, byId);
        if (version < 3) db.inventory = (db.inventory ?? []).filter((i) => !((i.category === 'tires' || i.category === 'tire_sets') && /^i\d+$/.test(i.id)));
        db.inventory = normalizeTires(add(db.inventory, seed.inventory, byId));
        if (version < 4) {
          const fresh = new Map(seed.inventory.map((i) => [i.id, i]));
          db.inventory = db.inventory.map((i) => {
            const f = fresh.get(i.id);
            if (!f) return i;
            const missing = Object.fromEntries(Object.entries(f.attributes).filter(([k]) => !(k in i.attributes)));
            return Object.keys(missing).length ? { ...i, attributes: { ...i.attributes, ...missing } } : i;
          });
        }
        db.driverIdentifications = add(db.driverIdentifications, seed.driverIdentifications, (x) => x.vehicleId);
        if (version < 7) {
          db.serviceProviders = add(db.serviceProviders, seed.serviceProviders, byId);
          db.tireChanges = add(db.tireChanges, seed.tireChanges, byId);
          const fresh = new Map(seed.inventory.map((i) => [i.id, i]));
          let n = db.serviceProviders.length + 1;
          const providerFor = (customerId: string, name: string) => {
            let sp = db.serviceProviders.find((x) => x.customerId === customerId && x.name === name);
            if (!sp) {
              sp = { id: `sp-m${n++}`, customerId, name, kinds: ['service', 'repair'], city: '', address: '', phone: '', email: '', contactPerson: '', taxId: '', notes: '', active: true, createdAt: new Date().toISOString() };
              db.serviceProviders.push(sp);
            }
            return sp.id;
          };
          db.inventory = db.inventory.map((i) => {
            const a = { ...i.attributes };
            const f = fresh.get(i.id)?.attributes;
            for (const k of ['providerId', 'repairCost', 'repairedAt']) if (f && f[k] !== undefined && a[k] === undefined) a[k] = f[k];
            for (const k of ['provider', 'inspector', 'supplier']) {
              if (i.category === 'toll_tags' || i.category === 'fuel_cards') continue;
              const name = a[k];
              if (typeof name === 'string' && name) a.providerId ??= providerFor(i.customerId, name);
              if (k in a) delete a[k];
            }
            return { ...i, attributes: a };
          });
        }
        return p as DbState;
      },
      merge: (persisted, current) => {
        const p = persisted as Partial<DbState> | undefined;
        if (!p?.db) return current;
        const shift = p.dataDay ? differenceInCalendarDays(new Date(todayKey()), new Date(p.dataDay)) : 0;
        const touched = p.touched ?? [];
        const db = shiftDb(p.db as Database, shift, new Set(touched));
        return { ...current, db: { ...current.db, ...db, accounts: db.accounts ?? {}, settings: { ...current.db.settings, ...db.settings } }, dataDay: todayKey(), touched };
      },
    },
  ),
);
