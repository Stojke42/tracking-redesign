import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { useScope } from '@/hooks/useScope';
import { useSession } from '@/store/session';
import { useUi } from '@/store/ui';
import { NAV } from './nav';
import { cn } from '@/components/ui';

export function AppSidebar({ mobileOpen, onCloseMobile }: { mobileOpen: boolean; onCloseMobile: () => void }) {
  const scope = useScope();
  const expanded = useSession((s) => s.sidebarExpanded);
  const toggle = useSession((s) => s.toggleSidebar);
  const vehiclePanelOpen = useUi((s) => s.vehiclePanelOpen);
  const setUi = useUi((s) => s.set);
  const loc = useLocation();
  const nav = useNavigate();
  const role = scope.user?.role;
  const sections = NAV.map((s) => ({ ...s, items: s.items.filter((i) => scope.can(i.perm) && !(role && i.hideFor?.includes(role))) })).filter((s) => s.items.length);
  const showLabels = expanded || mobileOpen;

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-[950] bg-slate-950/40 lg:hidden" onClick={onCloseMobile} />}
      <aside
        className={cn(
          'z-[960] flex shrink-0 flex-col border-r border-slate-200/80 bg-white transition-[width,transform] duration-200 dark:border-slate-800 dark:bg-slate-900',
          'fixed inset-y-0 left-0 lg:static lg:translate-x-0',
          mobileOpen ? 'w-64 translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0',
          !mobileOpen && (expanded ? 'lg:w-60' : 'lg:w-[68px]'),
        )}
      >
        <nav className="thin-scroll flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-3">
          {sections.map((s, si) => (
            <div key={s.id} className={cn(si > 0 && 'mt-4')}>
              {showLabels ? (
                <div className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">{s.label}</div>
              ) : (
                si > 0 && <div className="mx-3 mb-2 border-t border-slate-100 dark:border-slate-800" />
              )}
              <ul className="space-y-0.5">
                {s.items.map((it) => {
                  const isMap = loc.pathname.startsWith('/map');
                  const active = it.toggleVehicles
                    ? isMap && vehiclePanelOpen
                    : it.id === 'map'
                      ? isMap && !vehiclePanelOpen
                      : loc.pathname === it.to || (it.to !== '/' && loc.pathname.startsWith(it.to + '/')) || loc.pathname === it.to;
                  const cls = cn(
                    'group relative flex h-10 items-center gap-3 rounded-xl px-[13px] text-[13.5px] font-medium transition-colors',
                    active
                      ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-200'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white',
                  );
                  const content = (
                    <>
                      {active && <span className="absolute -left-2.5 top-2 h-6 w-1 rounded-r-full bg-brand-600" />}
                      <it.icon size={19} className="shrink-0" />
                      {showLabels && <span className="truncate">{it.label}</span>}
                      {!showLabels && (
                        <span className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg bg-navy-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg group-hover:block">
                          {it.label}
                        </span>
                      )}
                    </>
                  );
                  if (it.toggleVehicles || it.id === 'map')
                    return (
                      <li key={it.id}>
                        <button
                          className={cn(cls, 'w-full')}
                          onClick={() => {
                            if (it.toggleVehicles) setUi({ vehiclePanelOpen: isMap ? !vehiclePanelOpen : true, mobileVehicleSheet: true });
                            else setUi({ vehiclePanelOpen: false });
                            if (!isMap) nav('/map');
                            onCloseMobile();
                          }}
                        >
                          {content}
                        </button>
                      </li>
                    );
                  return (
                    <li key={it.id}>
                      <NavLink to={it.to} className={cls} onClick={onCloseMobile} end={it.to === '/driver' || it.to === '/technical'}>
                        {content}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="space-y-0.5 border-t border-slate-100 p-2.5 dark:border-slate-800">
          <button
            onClick={toggle}
            className="hidden h-9 w-full items-center gap-3 rounded-xl px-[13px] text-[13px] font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 lg:flex"
          >
            {expanded ? <ChevronsLeft size={17} /> : <ChevronsRight size={17} />}
            {expanded && <span>Skupi meni</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
