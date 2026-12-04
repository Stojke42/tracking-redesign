import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  Car,
  Check,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { Avatar, Badge, Button, MenuItem, Popover, cn } from '@/components/ui';
import { useScope, useCurrentUser } from '@/hooks/useScope';
import { useSession } from '@/store/session';
import { useDb } from '@/store/db';
import { useUi } from '@/store/ui';
import { useLive } from '@/store/live';
import { VEHICLE_STATE_META } from '@/lib/labels';
import { fmtRelative, matches } from '@/lib/format';
import { Logo } from './Logo';

export function TopNavigation({ onMenu }: { onMenu: () => void }) {
  return (
    <header className="relative z-[970] flex h-14 shrink-0 items-center gap-2 border-b border-slate-200/80 bg-white/95 px-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:gap-3 sm:px-4">
      <Button variant="ghost" size="icon-sm" icon={Menu} className="lg:hidden" onClick={onMenu} aria-label="Meni" />
      <div className="w-auto lg:w-[188px]">
        <Logo />
      </div>
      <CustomerSwitcher />
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
        <LiveBadge />
        <ThemeToggle />
        <NotificationCenter />
        <UserMenu />
      </div>
    </header>
  );
}

function LiveBadge() {
  const live = useDb((s) => s.db.settings.liveSimulation);
  return (
    <div
      title={live ? 'Prijem GPS podataka u realnom vremenu je aktivan' : 'Prijem podataka u realnom vremenu je pauziran'}
      className={cn(
        'hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset md:flex',
        live ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30' : 'bg-slate-100 text-slate-500 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700',
      )}
    >
      <span className="relative flex h-2 w-2">
        {live && <span className="pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-500" />}
        <span className={cn('relative inline-flex h-2 w-2 rounded-full', live ? 'bg-emerald-500' : 'bg-slate-400')} />
      </span>
      {live ? 'UŽIVO' : 'PAUZIRANO'}
    </div>
  );
}

function ThemeToggle() {
  const theme = useSession((s) => s.theme);
  const setTheme = useSession((s) => s.setTheme);
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      icon={theme === 'dark' ? Sun : Moon}
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      aria-label="Promeni temu"
      title={theme === 'dark' ? 'Svetla tema' : 'Tamna tema'}
    />
  );
}

function CustomerSwitcher() {
  const user = useCurrentUser();
  const customers = useDb((s) => s.db.customers);
  const active = useSession((s) => s.activeCustomerId);
  const setActive = useSession((s) => s.setActiveCustomer);
  const setUi = useUi((s) => s.set);
  if (!user) return null;
  const mine = user.role === 'superadmin' ? customers : customers.filter((c) => user.customerIds?.includes(c.id));
  const current = user.role === 'superadmin' ? (active === 'all' ? null : customers.find((c) => c.id === active)) : mine[0];
  const label = user.role === 'superadmin' ? current?.name ?? 'Svi klijenti' : mine.length > 1 ? `${mine.length} klijenta` : current?.name ?? '—';
  const select = (id: string) => {
    setActive(id);
    setUi({ selectedVehicleIds: [], selectedRouteId: null });
  };
  return (
    <Popover
      trigger={({ toggle }) => (
        <button
          onClick={user.role === 'superadmin' ? toggle : undefined}
          className={cn(
            'hidden h-9 max-w-[220px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 text-left text-[13px] dark:border-slate-700 dark:bg-slate-800/60 md:flex',
            user.role === 'superadmin' ? 'hover:bg-slate-100 dark:hover:bg-slate-800' : 'cursor-default',
          )}
          title="Aktivni klijent"
        >
          <Building2 size={15} className="shrink-0 text-slate-400" />
          <span className="truncate font-medium text-slate-700 dark:text-slate-200">{label}</span>
          {user.role === 'superadmin' && <ChevronDown size={14} className="shrink-0 text-slate-400" />}
        </button>
      )}
    >
      {(close) => (
        <div className="w-64">
          <div className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Aktivni klijent</div>
          <MenuItem icon={Building2} active={active === 'all'} onClick={() => (select('all'), close())} hint={`${customers.length}`}>
            Svi klijenti
          </MenuItem>
          {customers.map((c) => (
            <MenuItem key={c.id} icon={Building2} active={active === c.id} onClick={() => (select(c.id), close())} hint={c.status === 'inactive' ? 'neaktivan' : undefined}>
              {c.name}
            </MenuItem>
          ))}
        </div>
      )}
    </Popover>
  );
}

function GlobalSearch() {
  const scope = useScope();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const setUi = useUi((s) => s.set);
  const positions = useLive((s) => s.positions);
  const results = useMemo(() => {
    if (!q.trim()) return { vehicles: [], employees: [] };
    return {
      vehicles: scope.vehicles.filter((v) => matches(q, v.registration, v.name, v.make, v.model)).slice(0, 6),
      employees: scope.employees.filter((e) => matches(q, `${e.firstName} ${e.lastName}`, e.position)).slice(0, 4),
    };
  }, [q, scope]);
  if (!scope.user || scope.user.role === 'driver') return <div className="hidden flex-1 md:block" />;
  const goVehicle = (id: string) => {
    if (scope.can('tracking.view') && scope.trackableVehicleIds.has(id)) {
      setUi({ selectedVehicleIds: Array.from(new Set([...useUi.getState().selectedVehicleIds, id])), focusVehicleId: id, popupVehicleId: id, vehiclePanelOpen: true });
      nav('/map');
    } else if (scope.can('garage.view')) nav(`/garage/vehicles/${id}`);
    else nav('/technical/vehicles');
    setQ('');
    setOpen(false);
  };
  const total = results.vehicles.length + results.employees.length;
  return (
    <div className="relative hidden max-w-md flex-1 md:block">
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results.vehicles[0]) goVehicle(results.vehicles[0].id);
          if (e.key === 'Escape') setOpen(false);
        }}
        placeholder="Pretraga vozila, registracija, zaposlenih…"
        className="h-9 w-full rounded-xl border border-transparent bg-slate-100 pl-9 pr-3 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-brand-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/15 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
      />
      {open && q.trim() && (
        <div className="absolute left-0 right-0 top-full mt-1.5 animate-pop rounded-xl border border-slate-200 bg-white p-1.5 shadow-panel dark:border-slate-700 dark:bg-slate-900">
          {total === 0 && <div className="px-3 py-3 text-xs text-slate-400">Nema rezultata za „{q}”</div>}
          {results.vehicles.length > 0 && <div className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Vozila</div>}
          {results.vehicles.map((v) => {
            const st = positions[v.id]?.state ?? 'nogps';
            return (
              <button key={v.id} onMouseDown={() => goVehicle(v.id)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
                <Car size={15} className="text-slate-400" />
                <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">{v.registration}</span>
                <span className="truncate text-xs text-slate-500">{v.name}</span>
                <span className="ml-auto h-2 w-2 rounded-full" style={{ background: VEHICLE_STATE_META[st].color }} />
              </button>
            );
          })}
          {results.employees.length > 0 && scope.can('employees.view') && (
            <>
              <div className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Zaposleni</div>
              {results.employees.map((e) => (
                <button
                  key={e.id}
                  onMouseDown={() => {
                    nav(`/employees/${e.id}`);
                    setQ('');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Users size={15} className="text-slate-400" />
                  <span className="text-[13px] font-medium text-slate-800 dark:text-slate-100">
                    {e.firstName} {e.lastName}
                  </span>
                  <span className="truncate text-xs text-slate-500">{e.position}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function NotificationCenter() {
  const scope = useScope();
  const all = useDb((s) => s.db.notifications);
  const markRead = useDb((s) => s.markRead);
  const nav = useNavigate();
  const list = useMemo(() => {
    if (!scope.user) return [];
    if (scope.user.role === 'driver' || scope.user.role === 'gps_integrator') {
      return all.filter((n) => scope.customerIds.has(n.customerId) && (n.type === 'system' || (n.vehicleId && scope.vehicleIds.has(n.vehicleId) && (scope.user!.role === 'gps_integrator' ? n.category === 'device_offline' : n.type === 'maintenance'))));
    }
    return all.filter((n) => scope.customerIds.has(n.customerId) && (!n.vehicleId || scope.vehicleIds.has(n.vehicleId)));
  }, [all, scope]);
  const unread = list.filter((n) => !n.read).length;
  const sevColor = { low: 'bg-slate-400', medium: 'bg-amber-500', high: 'bg-red-500' };
  return (
    <Popover
      align="right"
      trigger={({ toggle }) => (
        <button onClick={toggle} className="relative flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Obaveštenja">
          <Bell size={17} />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white ring-2 ring-white dark:ring-slate-900">{unread > 9 ? '9+' : unread}</span>}
        </button>
      )}
      className="w-[calc(100vw-1.5rem)] max-w-[380px] p-0"
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Obaveštenja</div>
              <div className="text-[11px] text-slate-400">{unread} nepročitanih</div>
            </div>
            <Button size="xs" variant="ghost" icon={Check} onClick={() => markRead(list.map((n) => n.id))}>
              Označi sve
            </Button>
          </div>
          <div className="thin-scroll max-h-[420px] overflow-y-auto p-1.5">
            {list.length === 0 && <div className="px-3 py-8 text-center text-xs text-slate-400">Nema obaveštenja</div>}
            {list.slice(0, 30).map((n) => (
              <button
                key={n.id}
                onClick={() => {
                  markRead([n.id]);
                  if (scope.can('alerts.view')) {
                    nav('/alerts?tab=history');
                    close();
                  }
                }}
                className={cn('flex w-full gap-3 rounded-lg px-2.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800', !n.read && 'bg-brand-50/50 dark:bg-brand-500/5')}
              >
                <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', sevColor[n.severity])} />
                <div className="min-w-0 flex-1">
                  <div className={cn('truncate text-[13px] text-slate-800 dark:text-slate-100', !n.read && 'font-semibold')}>{n.title}</div>
                  <div className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{n.message}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                    {fmtRelative(n.timestamp)} · {n.channel.toUpperCase()}
                    {n.status === 'failed' && <Badge tone="red">neuspešno</Badge>}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </Popover>
  );
}

function UserMenu() {
  const user = useCurrentUser();
  const logout = useSession((s) => s.logout);
  const theme = useSession((s) => s.theme);
  const setTheme = useSession((s) => s.setTheme);
  const nav = useNavigate();
  if (!user) return null;
  return (
    <Popover
      align="right"
      trigger={({ toggle }) => (
        <button onClick={toggle} className="ml-0.5 rounded-full" aria-label="Korisnički meni">
          <Avatar name={user.name} color={user.avatarColor} size={32} />
        </button>
      )}
      className="w-64"
    >
      {(close) => (
        <div>
          <div className="flex items-center gap-3 border-b border-slate-100 px-2.5 pb-3 pt-2 dark:border-slate-800">
            <Avatar name={user.name} color={user.avatarColor} size={38} />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">{user.name}</div>
              <div className="truncate text-xs text-slate-500">{user.title}</div>
            </div>
          </div>
          <div className="pt-1.5">
            <MenuItem
              icon={User}
              onClick={() => {
                close();
                nav('/profile');
              }}
            >
              Moj profil
            </MenuItem>
            <MenuItem icon={theme === 'dark' ? Sun : Moon} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? 'Svetla tema' : 'Tamna tema'}
            </MenuItem>
            <MenuItem
              icon={LogOut}
              danger
              onClick={() => {
                logout();
                nav('/login');
              }}
            >
              Odjava
            </MenuItem>
          </div>
        </div>
      )}
    </Popover>
  );
}
