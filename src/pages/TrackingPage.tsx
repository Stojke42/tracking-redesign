import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Car, ChevronLeft, ChevronRight, Expand, Fuel, MapPin, PanelLeftClose, Route as RouteIcon, Siren, X } from 'lucide-react';
import { Button, Tabs, cn } from '@/components/ui';
import { FleetMap, FitBounds, FlyTo, GeofenceLayer, GhostRoutes, HighlightPoint, RouteLayer, VehicleMarkers } from '@/components/map/FleetMap';
import { VehicleTree } from '@/components/tracking/VehicleTree';
import { VehicleInfoPopup } from '@/components/tracking/VehicleInfoPopup';
import { AddressSearchView, EventsView, FuelView, RoutesView, routeEvents, useSelectedRoute } from '@/components/tracking/ReportViews';
import { RouteDetails, RoutePlaybackBar } from '@/components/tracking/RouteDetails';
import { useLookups, useScope } from '@/hooks/useScope';
import { useLive } from '@/store/live';
import { useUi } from '@/store/ui';
import { ROUTE_POINTS } from '@/lib/seed';
import { VEHICLE_STATE_META } from '@/lib/labels';
import type { LatLng } from '@/lib/geo';

export function TrackingPage() {
  const scope = useScope();
  const lk = useLookups();
  const positions = useLive((s) => s.positions);
  const ui = useUi();
  const route = useSelectedRoute();
  const nav = useNavigate();

  const trackable = useMemo(() => scope.vehicles.filter((v) => scope.trackableVehicleIds.has(v.id)), [scope]);
  const selectedIds = ui.selectedVehicleIds.filter((id) => scope.trackableVehicleIds.has(id));
  const shown = selectedIds.length ? trackable.filter((v) => selectedIds.includes(v.id)) : trackable;
  const panelOpen = selectedIds.length > 0 && ui.reportPanelOpen;

  const fitPoints = useMemo<LatLng[]>(() => {
    if (route) return (ROUTE_POINTS[route.id] ?? []).map((p) => [p[1], p[2]] as LatLng);
    if (ui.highlightRouteIds.length) return ui.highlightRouteIds.flatMap((id) => (ROUTE_POINTS[id] ?? []).filter((_, i) => i % 4 === 0).map((p) => [p[1], p[2]] as LatLng));
    if (ui.highlightPoint) return [[ui.highlightPoint.lat, ui.highlightPoint.lng]];
    return shown.map((v) => positions[v.id]).filter(Boolean).filter((l) => l.state !== 'nogps').map((l) => [l.lat, l.lng] as LatLng);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.id, ui.highlightRouteIds, ui.highlightPoint, shown.length, ui.fitNonce, selectedIds.join(',')]);

  const counts = useMemo(() => {
    const c = { moving: 0, parked: 0, offline: 0, nogps: 0 };
    for (const v of scope.vehicles) {
      const s = positions[v.id]?.state ?? 'nogps';
      if (s === 'moving') c.moving++;
      else if (s === 'parked' || s === 'idle') c.parked++;
      else if (s === 'offline') c.offline++;
      else c.nogps++;
    }
    return c;
  }, [scope.vehicles, positions]);

  const focus = ui.focusVehicleId ? positions[ui.focusVehicleId] : null;
  const fitKey = `${route?.id ?? ''}|${ui.highlightRouteIds.join(',')}|${ui.highlightPoint?.lat ?? ''}|${ui.fitNonce}|${selectedIds.length ? selectedIds.join(',') : 'all'}`;

  return (
    <div className="relative flex h-full">
      {/* -------- vehicle panel (desktop) */}
      <aside
        className={cn(
          'z-[600] hidden w-[316px] shrink-0 flex-col border-r border-slate-200/80 bg-white transition-all dark:border-slate-800 dark:bg-slate-900 md:flex',
          !ui.vehiclePanelOpen && '!hidden',
        )}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Sva vozila</h2>
            <p className="text-[11px] text-slate-400">{scope.vehicles.length} vozila u vašem opsegu</p>
          </div>
          <Button size="icon-sm" variant="ghost" icon={PanelLeftClose} onClick={() => ui.set({ vehiclePanelOpen: false })} title="Sakrij panel" />
        </div>
        <VehicleTree onFocus={(v) => ui.set({ focusVehicleId: v.id, popupVehicleId: v.id })} />
      </aside>

      {/* -------- mobile bottom sheet */}
      {ui.mobileVehicleSheet && ui.vehiclePanelOpen && (
        <div className="fixed inset-x-0 bottom-0 z-[800] flex h-[62vh] flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 md:hidden">
          <div className="flex items-center justify-between px-4 pb-1 pt-2">
            <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-200 dark:bg-slate-700" />
          </div>
          <div className="flex items-center justify-between px-4 pb-2">
            <h2 className="text-sm font-semibold">Sva vozila</h2>
            <Button size="icon-sm" variant="ghost" icon={X} onClick={() => ui.set({ mobileVehicleSheet: false })} />
          </div>
          <VehicleTree onFocus={(v) => ui.set({ focusVehicleId: v.id, popupVehicleId: v.id, mobileVehicleSheet: false })} />
        </div>
      )}

      {/* -------- map */}
      <div className="relative min-w-0 flex-1">
        <FleetMap
          onFit={() => ui.fit()}
          onCenter={ui.focusVehicleId ? () => ui.set({ focusVehicleId: ui.focusVehicleId, fitNonce: ui.fitNonce }) : undefined}
          overlay={
            <>
              <div className="pointer-events-none absolute left-3 right-16 top-3 z-[500] flex flex-wrap items-start gap-2">
                {!ui.vehiclePanelOpen && (
                  <Button size="sm" variant="outline" icon={Car} className="pointer-events-auto shadow-panel" onClick={() => ui.set({ vehiclePanelOpen: true, mobileVehicleSheet: true })}>
                    Sva vozila
                  </Button>
                )}
                <button
                  onClick={() => ui.set({ vehiclePanelOpen: true, mobileVehicleSheet: true })}
                  className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white/95 p-1 shadow-panel backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 md:hidden"
                >
                  <Car size={15} className="mx-1.5 text-slate-500" />
                </button>
                <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-slate-200/80 bg-white/95 p-1 shadow-panel backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
                  {(
                    [
                      ['moving', counts.moving],
                      ['parked', counts.parked],
                      ['offline', counts.offline],
                      ['nogps', counts.nogps],
                    ] as const
                  ).map(([k, n]) => (
                    <div key={k} className="flex items-center gap-1.5 rounded-lg px-2 py-1" title={VEHICLE_STATE_META[k].label}>
                      <span className="h-2 w-2 rounded-full" style={{ background: VEHICLE_STATE_META[k].color }} />
                      <span className="text-[13px] font-semibold tabular-nums text-slate-800 dark:text-slate-100">{n}</span>
                      <span className="hidden text-[11px] text-slate-500 xl:inline">{VEHICLE_STATE_META[k].label}</span>
                    </div>
                  ))}
                </div>
                <div className="pointer-events-auto hidden items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/95 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 shadow-panel dark:border-emerald-500/30 dark:bg-emerald-950/80 dark:text-emerald-300 sm:flex">
                  <span className="relative flex h-2 w-2">
                    <span className="pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-500" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  Uživo · praćenje u realnom vremenu
                </div>
                {selectedIds.length === 0 && (
                  <div className="pointer-events-auto hidden rounded-xl bg-navy-900/85 px-3 py-1.5 text-[11px] font-medium text-white shadow-panel lg:block">
                    Prikazana su sva vozila · izaberite vozila ili grupu za istoriju kretanja
                  </div>
                )}
                {(ui.highlightRouteIds.length > 0 || ui.highlightPoint) && (
                  <Button size="xs" variant="outline" icon={X} className="pointer-events-auto shadow-panel" onClick={() => ui.set({ highlightRouteIds: [], highlightPoint: null })}>
                    Ukloni označavanje
                  </Button>
                )}
              </div>
              {route && (
                <div className="pointer-events-none absolute inset-x-3 bottom-6 z-[500] flex justify-center">
                  <RoutePlaybackBar route={route} />
                </div>
              )}
              {selectedIds.length > 0 && !ui.reportPanelOpen && (
                <button
                  onClick={() => ui.set({ reportPanelOpen: true })}
                  className="absolute right-14 top-1/2 z-[500] flex -translate-y-1/2 items-center gap-1 rounded-l-xl rounded-r-md bg-navy-800 px-2 py-3 text-xs font-medium text-white shadow-panel"
                >
                  <ChevronLeft size={15} /> Rute
                </button>
              )}
            </>
          }
        >
          {ui.mapToggles.geofences && <GeofenceLayer geofences={scope.geofences} labels={ui.mapToggles.labels} />}
          <GhostRoutes routeIds={ui.highlightRouteIds} activeId={route?.id} onClick={(id) => ui.selectRoute(id)} />
          {route && (
            <RouteLayer
              routeId={route.id}
              events={routeEvents(route.id)}
              showEvents={ui.mapToggles.events}
              eventTypes={ui.mapEventTypes}
              cursor={ui.cursor}
              vehicleType={lk.vehicles.get(route.vehicleId)?.type}
              highlightEventId={ui.highlightEventId}
              onEventClick={(e) => ui.set({ highlightEventId: e.id })}
            />
          )}
          {ui.highlightPoint && <HighlightPoint {...ui.highlightPoint} />}
          <VehicleMarkers
            vehicles={route ? shown.filter((v) => v.id !== route.vehicleId) : shown}
            positions={positions}
            selectedId={ui.focusVehicleId}
            showTrails={ui.mapToggles.trails}
            showLabels={ui.mapToggles.labels}
            popupVehicleId={ui.popupVehicleId}
            onClick={(v) => ui.set({ focusVehicleId: v.id, popupVehicleId: null })}
            popup={(v, live) => <VehicleInfoPopup v={v} live={live} />}
          />
          <FitBounds points={fitPoints} nonce={fitKey} padding={route ? [80, 80] : [70, 70]} maxZoom={route ? 15 : 12} />
          <FlyTo to={focus ? [focus.lat, focus.lng] : null} nonce={`${ui.focusVehicleId}|${ui.popupVehicleId}`} />
        </FleetMap>
      </div>

      {/* -------- contextual route / report panel */}
      {panelOpen && (
        <aside className="fixed inset-0 z-[850] flex w-full animate-slide-in-right flex-col border-l border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 md:static md:z-[600] md:w-[440px] md:shrink-0 xl:w-[500px]">
          <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Istorija kretanja i izveštaji</h2>
              <p className="truncate text-[11px] text-slate-400">
                {selectedIds.length} izabrano: {selectedIds.slice(0, 4).map((id) => lk.reg(id)).join(', ')}
                {selectedIds.length > 4 && ` +${selectedIds.length - 4}`}
              </p>
            </div>
            <Button size="icon-sm" variant="ghost" icon={Expand} title="Otvori u punom prikazu izveštaja" onClick={() => nav('/reports')} />
            <Button size="icon-sm" variant="ghost" icon={ChevronRight} title="Sakrij panel" onClick={() => ui.set({ reportPanelOpen: false })} />
          </div>
          {route ? (
            <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-4">
              <RouteDetails route={route} onBack={() => ui.selectRoute(null)} />
            </div>
          ) : (
            <>
              <Tabs
                className="px-3"
                size="sm"
                value={ui.reportTab}
                onChange={(t) => ui.set({ reportTab: t })}
                tabs={[
                  { id: 'routes', label: 'Rute', icon: RouteIcon },
                  { id: 'events', label: 'Događaji', icon: Siren },
                  { id: 'fuel', label: 'Gorivo', icon: Fuel },
                  { id: 'search', label: 'Pretraga adrese', icon: MapPin },
                ]}
              />
              <div className="min-h-0 flex-1 p-3">
                {ui.reportTab === 'routes' && <RoutesView compact />}
                {ui.reportTab === 'events' && <EventsView compact />}
                {ui.reportTab === 'fuel' && <FuelView compact />}
                {ui.reportTab === 'search' && <AddressSearchView compact />}
              </div>
            </>
          )}
        </aside>
      )}
    </div>
  );
}
