import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { TopNavigation } from './TopNavigation';
import { AppSidebar } from './AppSidebar';
import { useScope } from '@/hooks/useScope';
import { useLiveSimulation, useReportScheduler, useDayRollover } from '@/hooks/useBackground';
import { NAV, ROUTE_PERMS } from './nav';
import { EmptyState, Button } from '@/components/ui';
import { homeRouteFor } from '@/lib/permissions';
import { useNavigate } from 'react-router-dom';
import { useSession } from '@/store/session';
import { useCheckNotifications } from '@/hooks/useChecks';

export function AppShell() {
  const scope = useScope();
  const [mobileOpen, setMobileOpen] = useState(false);
  const loc = useLocation();
  const setSidebar = useSession((s) => s.setSidebar);
  useLiveSimulation();
  useReportScheduler();
  useDayRollover();
  useCheckNotifications();
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1279px)');
    if (mq.matches) setSidebar(false);
  }, [setSidebar]);
  useEffect(() => setMobileOpen(false), [loc.pathname]);
  if (!scope.user) return <Navigate to="/login" replace />;
  return (
    <div className="flex h-full flex-col">
      <TopNavigation onMenu={() => setMobileOpen(true)} />
      <div className="flex min-h-0 flex-1">
        <AppSidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
        <main className="relative min-w-0 flex-1 overflow-hidden">
          <RouteGuard>
            <Outlet />
          </RouteGuard>
        </main>
      </div>
    </div>
  );
}

function RouteGuard({ children }: { children: React.ReactNode }) {
  const scope = useScope();
  const loc = useLocation();
  const nav = useNavigate();
  const rule = ROUTE_PERMS.find(([p]) => loc.pathname === p || loc.pathname.startsWith(p + '/'));
  if (loc.pathname === '/') return <Navigate to={homeRouteFor(scope.user!.role)} replace />;
  // Integrators may open device pages but never the operational tracking map
  if (rule && !scope.can(rule[1])) {
    // Show the module's name as users know it from the menu, not the internal route path.
    const moduleName = NAV.flatMap((s) => s.items).find((i) => i.to === rule[0])?.label ?? 'ovaj modul';
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-xl bg-primary p-2 shadow-xs ring-1 ring-secondary ring-inset">
          <EmptyState
            icon={ShieldAlert}
            title="Pristup nije dozvoljen"
            description={`Vaša uloga nema pristup modulu „${moduleName}”. Ako vam je potreban, obratite se administratoru naloga.`}
            action={
              <Button variant="primary" onClick={() => nav(homeRouteFor(scope.user!.role))}>
                Nazad na početnu
              </Button>
            }
          />
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export function PageContainer({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="thin-scroll h-full overflow-y-auto">
      <div className={`mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 ${className}`}>{children}</div>
    </div>
  );
}
