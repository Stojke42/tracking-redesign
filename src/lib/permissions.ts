import type { DemoUser, Employee, Permission, RoleKey } from '@/types';

const ALL: Permission[] = [
  'tracking.view', 'routes.view', 'reports.view', 'dashboard.view', 'groups.view', 'groups.manage', 'vehicles.edit', 'vehicles.immobilize', 'garage.view',
  'garage.manage', 'geofences.view', 'geofences.manage', 'employees.view', 'employees.manage', 'privateLocations.view', 'alerts.view',
  'alerts.manage', 'autoreports.manage', 'maintenance.view', 'maintenance.manage', 'customers.manage', 'users.manage', 'devices.view',
  'devices.manage', 'telemetry.view', 'settings.manage',
];

export const ROLE_PERMISSIONS: Record<RoleKey, Permission[]> = {
  superadmin: ALL,
  customer_admin: ALL.filter((p) => p !== 'customers.manage' && p !== 'devices.manage'),
  fleet_admin: [
    'tracking.view', 'routes.view', 'reports.view', 'dashboard.view', 'groups.view', 'groups.manage', 'vehicles.edit', 'vehicles.immobilize', 'garage.view',
    'garage.manage', 'geofences.view', 'geofences.manage', 'employees.view', 'employees.manage', 'privateLocations.view', 'alerts.view',
    'alerts.manage', 'autoreports.manage', 'maintenance.view', 'maintenance.manage', 'telemetry.view',
  ],
  fleet_manager: ['tracking.view', 'routes.view', 'reports.view', 'dashboard.view', 'groups.view', 'garage.view', 'geofences.view', 'alerts.view', 'maintenance.view', 'telemetry.view'],
  driver: ['driver.portal'],
  gps_integrator: ['technical.portal', 'devices.view', 'devices.manage', 'telemetry.view'],
};

/** Permissions an administrator may grant individually on top of a role. */
export const GRANTABLE_PERMISSIONS: Permission[] = [
  'vehicles.edit', 'vehicles.immobilize', 'groups.manage', 'garage.manage', 'geofences.manage', 'maintenance.manage', 'alerts.manage', 'autoreports.manage', 'employees.view', 'privateLocations.view',
];

export const PERMISSION_LABELS: Record<Permission, string> = {
  'tracking.view': 'Praćenje vozila na mapi',
  'routes.view': 'Istorija kretanja',
  'reports.view': 'Izveštaji',
  'dashboard.view': 'Analitika',
  'groups.view': 'Pregled grupa vozila',
  'groups.manage': 'Upravljanje grupama',
  'vehicles.edit': 'Izmena vozila',
  'vehicles.immobilize': 'Blokada vozila (imobilizator)',
  'garage.view': 'Pregled garaže',
  'garage.manage': 'Upravljanje inventarom',
  'geofences.view': 'Pregled specijalnih lokacija',
  'geofences.manage': 'Upravljanje specijalnim lokacijama',
  'employees.view': 'Pregled zaposlenih',
  'employees.manage': 'Upravljanje zaposlenima',
  'privateLocations.view': 'Privatne lokacije zaposlenih',
  'alerts.view': 'Pregled alarma',
  'alerts.manage': 'Konfiguracija alarma',
  'autoreports.manage': 'Automatski izveštaji',
  'maintenance.view': 'Pregled održavanja',
  'maintenance.manage': 'Upravljanje održavanjem',
  'customers.manage': 'Administracija klijenata',
  'users.manage': 'Korisnici i prava',
  'devices.view': 'Pregled GPS uređaja',
  'devices.manage': 'Dodela i zamena GPS uređaja',
  'telemetry.view': 'Telemetrija uživo',
  'settings.manage': 'Sistemska podešavanja',
  'driver.portal': 'Vozački panel',
  'technical.portal': 'Tehnički panel',
};

export function permissionsFor(user: DemoUser | null, employee: Employee | null): Set<Permission> {
  if (!user) return new Set();
  const set = new Set<Permission>(ROLE_PERMISSIONS[user.role]);
  if (employee && (user.role === 'fleet_manager' || user.role === 'fleet_admin')) employee.extraPermissions.forEach((p) => set.add(p));
  return set;
}

export const ADMIN_ROLES: RoleKey[] = ['superadmin', 'customer_admin', 'fleet_admin'];

/** Which roles a given role is allowed to assign to others (cannot escalate). */
export function assignableRoles(role: RoleKey): RoleKey[] {
  switch (role) {
    case 'superadmin':
      return ['customer_admin', 'fleet_admin', 'fleet_manager', 'driver'];
    case 'customer_admin':
      return ['customer_admin', 'fleet_admin', 'fleet_manager', 'driver'];
    case 'fleet_admin':
      return ['fleet_manager', 'driver'];
    default:
      return [];
  }
}

export function homeRouteFor(role: RoleKey) {
  if (role === 'driver') return '/driver';
  if (role === 'gps_integrator') return '/technical';
  return '/map';
}
