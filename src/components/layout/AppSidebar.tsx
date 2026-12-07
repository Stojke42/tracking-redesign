import { NavLink } from 'react-router-dom';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { useScope } from '@/hooks/useScope';
import { useSession } from '@/store/session';
import { NAV } from './nav';
import { cn } from '@/components/ui';

export function AppSidebar({ mobileOpen, onCloseMobile }: { mobileOpen: boolean; onCloseMobile: () => void }) {
  const scope = useScope();
  const expanded = useSession((s) => s.sidebarExpanded);
  const toggle = useSession((s) => s.toggleSidebar);
  const role = scope.user?.role;
  const sections = NAV.map((s) => ({ ...s, items: s.items.filter((i) => scope.can(i.perm) && !(role && i.hideFor?.includes(role))) })).filter((s) => s.items.length);
  const showLabels = expanded || mobileOpen;

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-950 bg-overlay/70 backdrop-blur-[6px] lg:hidden" onClick={onCloseMobile} aria-hidden />}
      <aside
        aria-label="Glavni meni"
        className={cn(
          'z-960 flex shrink-0 flex-col border-r border-secondary bg-primary transition-[width,transform] duration-200',
          'fixed inset-y-0 left-0 lg:static lg:translate-x-0',
          mobileOpen ? 'w-72 translate-x-0 shadow-xl' : '-translate-x-full lg:translate-x-0',
          !mobileOpen && (expanded ? 'lg:w-64' : 'lg:w-[68px]'),
        )}
      >
        <nav className="thin-scroll flex-1 overflow-y-auto overflow-x-hidden px-3 py-4">
          {sections.map((s, si) => (
            <div key={s.id} className={cn(si > 0 && 'mt-5')}>
              {showLabels ? (
                <div className="mb-1 px-3 text-xs font-semibold text-quaternary">{s.label}</div>
              ) : (
                si > 0 && <div className="mx-2 mb-3 border-t border-secondary" role="separator" />
              )}
              <ul className="space-y-0.5">
                {s.items.map((it) => (
                  <li key={it.id}>
                    <NavLink
                      to={it.to}
                      onClick={onCloseMobile}
                      end={it.to === '/driver' || it.to === '/technical'}
                      // When the menu is collapsed to icons, the label is still the link's accessible name.
                      aria-label={showLabels ? undefined : it.label}
                      className={({ isActive }) =>
                        cn(
                          'group relative flex h-10 items-center gap-3 rounded-md px-[11px] text-sm font-semibold transition duration-100 ease-linear outline-brand focus-visible:outline-2 focus-visible:outline-offset-2',
                          isActive ? 'bg-active text-secondary_hover' : 'text-secondary hover:bg-primary_hover hover:text-secondary_hover',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <it.icon size={20} className={cn('shrink-0', isActive ? 'text-fg-brand-primary' : 'text-fg-quaternary group-hover:text-fg-quaternary_hover')} aria-hidden />
                          {showLabels && <span className="truncate">{it.label}</span>}
                          {!showLabels && (
                            <span
                              aria-hidden
                              className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg bg-primary-solid px-3 py-2 text-xs font-semibold text-white shadow-lg group-hover:block group-focus-visible:block"
                            >
                              {it.label}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-secondary p-3">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={expanded}
            aria-label={expanded ? 'Skupi meni' : 'Proširi meni'}
            className="hidden h-10 w-full items-center gap-3 rounded-md px-[11px] text-sm font-semibold text-secondary outline-brand hover:bg-primary_hover focus-visible:outline-2 lg:flex"
          >
            {expanded ? <ChevronsLeft size={20} className="text-fg-quaternary" aria-hidden /> : <ChevronsRight size={20} className="text-fg-quaternary" aria-hidden />}
            {expanded && <span>Skupi meni</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
