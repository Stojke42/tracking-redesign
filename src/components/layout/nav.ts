import {
  BellRing,
  Building2,
  CalendarClock,
  Cpu,
  FileBarChart,
  FolderTree,
  Fuel,
  Gauge,
  LayoutDashboard,
  ListChecks,
  Map,
  MapPinned,
  Route,
  Settings,
  ShieldCheck,
  Users,
  Warehouse,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { Permission, RoleKey } from '@/types';

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  to: string;
  perm: Permission;
  hideFor?: RoleKey[];
  toggleVehicles?: boolean;
}
export interface NavSection {
  id: string;
  label: string;
  items: NavItem[];
}

export const NAV: NavSection[] = [
  {
    id: 'operational',
    label: 'Operativa',
    items: [
      { id: 'map', label: 'Mapa praćenja', icon: Map, to: '/map', perm: 'tracking.view' },
      { id: 'dashboard', label: 'Analitika', icon: LayoutDashboard, to: '/dashboard', perm: 'dashboard.view' },
      { id: 'reports', label: 'Izveštaji', icon: FileBarChart, to: '/reports', perm: 'reports.view' },
      { id: 'fuel', label: 'Gorivo', icon: Fuel, to: '/fuel', perm: 'reports.view' },
      { id: 'groups', label: 'Grupe vozila', icon: FolderTree, to: '/groups', perm: 'groups.view' },
      { id: 'garage', label: 'Garaža', icon: Warehouse, to: '/garage', perm: 'garage.view' },
      { id: 'geofences', label: 'Specijalne lokacije', icon: MapPinned, to: '/geofences', perm: 'geofences.view' },
      { id: 'employees', label: 'Zaposleni', icon: Users, to: '/employees', perm: 'employees.view' },
      { id: 'alerts', label: 'Alarmiranja', icon: BellRing, to: '/alerts', perm: 'alerts.view' },
      { id: 'autoreports', label: 'Automatski izveštaji', icon: CalendarClock, to: '/auto-reports', perm: 'autoreports.manage' },
      { id: 'maintenance', label: 'Održavanje', icon: Wrench, to: '/maintenance', perm: 'maintenance.view' },
    ],
  },
  {
    id: 'driver',
    label: 'Vozač',
    items: [
      { id: 'driver', label: 'Moj panel', icon: Gauge, to: '/driver', perm: 'driver.portal' },
      { id: 'driver-trips', label: 'Moje vožnje', icon: Route, to: '/driver/trips', perm: 'driver.portal' },
    ],
  },
  {
    id: 'technical',
    label: 'Tehnika',
    items: [
      { id: 'technical', label: 'Tehnički panel', icon: Gauge, to: '/technical', perm: 'technical.portal' },
      { id: 'tech-devices', label: 'GPS uređaji', icon: Cpu, to: '/devices', perm: 'technical.portal' },
      { id: 'tech-vehicles', label: 'Tehnička lista vozila', icon: ListChecks, to: '/technical/vehicles', perm: 'technical.portal' },
    ],
  },
  {
    id: 'admin',
    label: 'Administracija',
    items: [
      { id: 'customers', label: 'Klijenti', icon: Building2, to: '/customers', perm: 'customers.manage' },
      { id: 'users', label: 'Korisnička prava', icon: ShieldCheck, to: '/users', perm: 'users.manage' },
      { id: 'devices', label: 'GPS uređaji', icon: Cpu, to: '/devices', perm: 'devices.view', hideFor: ['gps_integrator'] },
      { id: 'settings', label: 'Podešavanja', icon: Settings, to: '/settings', perm: 'settings.manage' },
    ],
  },
];

/** Route path prefix → permission, used by the route guard. */
export const ROUTE_PERMS: [string, Permission][] = [
  ['/map', 'tracking.view'],
  ['/dashboard', 'dashboard.view'],
  ['/reports', 'reports.view'],
  ['/fuel', 'reports.view'],
  ['/groups', 'groups.view'],
  ['/garage', 'garage.view'],
  ['/geofences', 'geofences.view'],
  ['/employees', 'employees.view'],
  ['/alerts', 'alerts.view'],
  ['/auto-reports', 'autoreports.manage'],
  ['/maintenance', 'maintenance.view'],
  ['/customers', 'customers.manage'],
  ['/users', 'users.manage'],
  ['/devices', 'devices.view'],
  ['/settings', 'settings.manage'],
  ['/driver', 'driver.portal'],
  ['/technical', 'technical.portal'],
];
