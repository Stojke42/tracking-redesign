import type {
  Customer,
  Database,
  DemoUser,
  Employee,
  Geofence,
  GpsDevice,
  Group,
  InventoryItem,
  Permission,
  Vehicle,
} from '@/types';
import { permissionsFor } from './permissions';

/** Every group the vehicle appears in: its home group first, then groups it is shared into. */
export function vehicleGroupIds(v: Pick<Vehicle, 'groupId' | 'sharedGroupIds'>): string[] {
  return v.sharedGroupIds?.length ? [v.groupId, ...v.sharedGroupIds.filter((g) => g !== v.groupId)] : [v.groupId];
}
export function inGroup(v: Pick<Vehicle, 'groupId' | 'sharedGroupIds'>, groupId: string) {
  return v.groupId === groupId || !!v.sharedGroupIds?.includes(groupId);
}

export interface Scope {
  user: DemoUser | null;
  employee: Employee | null;
  perms: Set<Permission>;
  can: (p: Permission) => boolean;
  customers: Customer[];
  customerIds: Set<string>;
  groups: Group[];
  groupIds: Set<string>;
  vehicles: Vehicle[];
  vehicleIds: Set<string>;
  /** Visible vehicles owned by another company (shared into one of this user's groups): view only. */
  sharedVehicleIds: Set<string>;
  /** Vehicles that can be shown on the operational tracking map */
  trackableVehicleIds: Set<string>;
  employees: Employee[];
  employeeIds: Set<string>;
  devices: GpsDevice[];
  geofences: Geofence[];
  inventory: InventoryItem[];
  /** for drivers: only routes driven by this employee */
  routeDriverFilter: string | null;
}

/**
 * Central data-visibility rules. Every screen reads data through this scope, so permissions
 * are enforced on the data layer and not only by hiding buttons.
 */
export function computeScope(db: Database, user: DemoUser | null, activeCustomerId: string): Scope {
  const employee = user?.employeeId ? db.employees.find((e) => e.id === user.employeeId) ?? null : null;
  const perms = permissionsFor(user, employee);
  const can = (p: Permission) => perms.has(p);
  const empty: Scope = {
    user, employee, perms, can, customers: [], customerIds: new Set(), groups: [], groupIds: new Set(), vehicles: [], vehicleIds: new Set(), sharedVehicleIds: new Set(),
    trackableVehicleIds: new Set(), employees: [], employeeIds: new Set(), devices: [], geofences: [], inventory: [], routeDriverFilter: null,
  };
  if (!user) return empty;

  // ---- customers
  let customers: Customer[];
  if (user.role === 'superadmin') customers = db.customers.filter((c) => activeCustomerId === 'all' || c.id === activeCustomerId);
  else customers = db.customers.filter((c) => user.customerIds?.includes(c.id));
  const customerIds = new Set(customers.map((c) => c.id));

  // ---- groups
  let groups = db.groups.filter((g) => customerIds.has(g.customerId));
  if (user.role === 'fleet_admin' || user.role === 'fleet_manager') groups = groups.filter((g) => employee?.groupIds.includes(g.id));
  if (user.role === 'driver') groups = [];
  const groupIds = new Set(groups.map((g) => g.id));

  // ---- vehicles
  let vehicles: Vehicle[];
  if (user.role === 'driver') {
    const me = user.employeeId;
    vehicles = db.vehicles.filter((v) => {
      if (!customerIds.has(v.customerId)) return false;
      const ident = db.driverIdentifications.find((d) => d.vehicleId === v.id);
      if (ident?.activeDriverId === me) return true;
      return v.defaultDriverId === me && (!ident || !ident.activeDriverId || ident.activeDriverId === me);
    });
  } else if (user.role === 'gps_integrator') {
    vehicles = db.vehicles.filter((v) => customerIds.has(v.customerId));
  } else {
    // home group or a group the vehicle is shared into (possibly from another company)
    const restricted = (user.role === 'fleet_admin' || user.role === 'fleet_manager') && employee;
    const groupById = new Map(groups.map((g) => [g.id, g]));
    vehicles = db.vehicles.filter((v) =>
      vehicleGroupIds(v).some((gid) => {
        const g = groupById.get(gid);
        if (!g) return false;
        // group-level matrix: fleet admins/managers can be limited to some vehicles of a group
        return !restricted || !g.vehicleExclusions?.[employee!.id]?.includes(v.id);
      }),
    );
  }
  const vehicleIds = new Set(vehicles.map((v) => v.id));
  const sharedVehicleIds = new Set(vehicles.filter((v) => !customerIds.has(v.customerId)).map((v) => v.id));
  const trackable = new Set(
    can('tracking.view') || user.role === 'driver'
      ? vehicles.filter((v) => v.gpsDeviceId && v.status === 'active').map((v) => v.id)
      : [],
  );

  // ---- employees
  let employees: Employee[] = [];
  if (user.role === 'superadmin' || user.role === 'customer_admin') employees = db.employees.filter((e) => customerIds.has(e.customerId));
  else if (user.role === 'fleet_admin' || (user.role === 'fleet_manager' && can('employees.view')))
    employees = db.employees.filter((e) => customerIds.has(e.customerId) && e.groupIds.some((g) => groupIds.has(g)) && e.role !== 'customer_admin');
  else if (user.role === 'driver' && employee) employees = [employee];
  else if (user.role === 'fleet_manager' && employee) {
    // names of drivers on accessible vehicles are visible in reports
    employees = db.employees.filter((e) => customerIds.has(e.customerId) && e.groupIds.some((g) => groupIds.has(g)) && e.role !== 'customer_admin');
  }
  // platform SuperAdmin records are managed only by SuperAdmins
  if (user.role !== 'superadmin') employees = employees.filter((e) => e.role !== 'superadmin' || e.id === user.employeeId);
  const employeeIds = new Set(employees.map((e) => e.id));
  const hiddenEmployeeIds = new Set(db.employees.filter((e) => e.role === 'superadmin' && !employeeIds.has(e.id)).map((e) => e.id));

  // ---- devices
  let devices: GpsDevice[] = [];
  if (user.role === 'superadmin') devices = db.gpsDevices.filter((d) => customerIds.has(d.customerId));
  else if (user.role === 'gps_integrator') devices = db.gpsDevices.filter((d) => customerIds.has(d.customerId));
  else if (can('devices.view')) devices = db.gpsDevices.filter((d) => customerIds.has(d.customerId) && (!d.vehicleId || vehicleIds.has(d.vehicleId)));

  // ---- geofences
  let geofences: Geofence[] = [];
  if (can('geofences.view') || can('tracking.view')) {
    geofences = db.geofences.filter((g) => customerIds.has(g.customerId));
    if (!can('privateLocations.view')) geofences = geofences.filter((g) => g.type !== 'private');
    else if (user.role === 'fleet_admin') geofences = geofences.filter((g) => g.type !== 'private' || !g.employeeId || employeeIds.has(g.employeeId));
  }

  // ---- inventory
  const isAdmin = ['superadmin', 'customer_admin', 'fleet_admin'].includes(user.role);
  let inventory: InventoryItem[] = [];
  if (can('garage.view'))
    inventory = db.inventory.filter((i) => {
      if (!customerIds.has(i.customerId)) return false;
      if (i.vehicleId) return vehicleIds.has(i.vehicleId);
      if (i.employeeId) return !hiddenEmployeeIds.has(i.employeeId) && (employeeIds.has(i.employeeId) || user.role === 'customer_admin' || user.role === 'superadmin');
      return isAdmin;
    });

  return {
    user, employee, perms, can, customers, customerIds, groups, groupIds, vehicles, vehicleIds, sharedVehicleIds, trackableVehicleIds: trackable,
    employees, employeeIds, devices, geofences, inventory, routeDriverFilter: user.role === 'driver' ? user.employeeId : null,
  };
}
