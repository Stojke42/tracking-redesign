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
  silent?: boolean;
}

interface DbState {
  db: Database;
  dataDay: string;
  /** Records whose dates the user (or the app, at a real moment) set: they are not moved when the demo day changes. */
  touched: string[];
  upsert: <K extends Collections>(key: K, item: ItemOf<K>, perm: Permission | null, log?: string) => boolean;
  remove: <K extends Collections>(key: K, id: string, perm: Permission | null, log?: string) => boolean;
  patch: <K extends Collections>(key: K, id: string, partial: Partial<ItemOf<K>>, perm: Permission | null, log?: string) => boolean;
  moveVehicle: (vehicleId: string, groupId: string) => boolean;
  /** Deletes a group in one step: moves its vehicles, and removes it from employees, alarm rules and report templates. */
  deleteGroup: (groupId: string, targetGroupId: string | null) => boolean;
  /** Deletes a geofence and clears every reference to it (zone alarm rules, employees' home location). */
  deleteGeofence: (geofenceId: string) => boolean;
  assignDevice: (deviceId: string, vehicleId: string | null) => boolean;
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
          const next = exists ? arr.map((x) => (x.id === it.id ? it : x)) : [it, ...arr];
          return { db: { ...s.db, [key]: next }, touched: addTouched(s.touched, [recordKey(key, it.id)]) };
        });
        if (logMsg) get().log(key, it.id, logMsg, (it.customerId as string) ?? null);
        return true;
      },
      remove: (key, id, perm, logMsg) => {
        const arr = get().db[key] as unknown as ({ id: string } & Record<string, unknown>)[];
        const it = arr.find((x) => x.id === id);
        if (!it) return false;
        if (perm && !guard(perm, scopeOptsFor(key, it))) return false;
        set((s) => ({ db: { ...s.db, [key]: (s.db[key] as unknown as { id: string }[]).filter((x) => x.id !== id) } }));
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
        if (!guard('groups.manage', { vehicleId, groupId })) return false;
        if (v.customerId !== g.customerId) {
          toast.error('Premeštanje nije moguće', 'Vozilo i grupa moraju pripadati istom klijentu.');
          return false;
        }
        const from = db.groups.find((x) => x.id === v.groupId);
        set((s) => ({ db: { ...s.db, vehicles: s.db.vehicles.map((x) => (x.id === vehicleId ? { ...x, groupId } : x)) } }));
        get().log('vehicle', vehicleId, `Vozilo ${v.registration} premešteno iz grupe ${from?.name ?? '—'} u grupu ${g.name}`, v.customerId);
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
            vehicles: target ? s.db.vehicles.map((v) => (v.groupId === groupId ? { ...v, groupId: target.id } : v)) : s.db.vehicles,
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
      version: 2,
      // v2: add records introduced later in the seed (e.g. Nikola's employee record, vehicle and RFID card)
      migrate: (persisted, version) => {
        const p = persisted as Partial<DbState> | undefined;
        if (!p?.db || version >= 2) return p as DbState;
        // seed is dated to today; align it with the persisted data day (merge shifts everything afterwards)
        const seed = p.dataDay ? shiftDb(createSeedDb(), differenceInCalendarDays(new Date(p.dataDay), new Date(todayKey()))) : createSeedDb();
        const add = <T,>(cur: T[] = [], fresh: T[], key: (x: T) => string) => {
          const have = new Set(cur.map(key));
          return [...cur, ...fresh.filter((x) => !have.has(key(x)))];
        };
        const db = p.db;
        const byId = (x: { id: string }) => x.id;
        db.employees = add(db.employees, seed.employees, byId);
        db.vehicles = add(db.vehicles, seed.vehicles, byId);
        db.gpsDevices = add(db.gpsDevices, seed.gpsDevices, byId);
        db.inventory = add(db.inventory, seed.inventory, byId);
        db.driverIdentifications = add(db.driverIdentifications, seed.driverIdentifications, (x) => x.vehicleId);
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
