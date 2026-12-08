import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ConfirmHost, Toaster } from '@/components/ui';
import { useThemeClass } from '@/hooks/useBackground';
import { LoginPage } from '@/pages/LoginPage';
import { TrackingPage } from '@/pages/TrackingPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { GroupsPage } from '@/pages/GroupsPage';
import { FuelPage } from '@/pages/FuelPage';
import { GaragePage } from '@/pages/garage/GaragePage';
import { VehicleDetailPage } from '@/pages/garage/VehicleDetailPage';
import { GeofencesPage } from '@/pages/GeofencesPage';
import { EmployeesPage } from '@/pages/EmployeesPage';
import { EmployeeProfilePage } from '@/pages/EmployeeProfilePage';
import { ProfilePage } from './pages/ProfilePage';
import { AlertsPage } from '@/pages/AlertsPage';
import { AutoReportsPage } from '@/pages/AutoReportsPage';
import { MaintenancePage } from '@/pages/MaintenancePage';
import { CustomersPage, CustomerDetailPage } from '@/pages/admin/CustomersPage';
import { UsersPage } from '@/pages/admin/UsersPage';
import { DevicesPage } from '@/pages/admin/DevicesPage';
import { SettingsPage } from '@/pages/admin/SettingsPage';
import { DriverDashboard, DriverTripsPage } from '@/pages/DriverPages';
import { TechnicalDashboard, TechnicalVehiclesPage } from '@/pages/TechnicalPages';

export function App() {
  useThemeClass();
  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<AppShell />}>
          <Route path="/" element={<div />} />
          <Route path="/map" element={<TrackingPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/fuel" element={<FuelPage />} />
          <Route path="/groups" element={<GroupsPage />} />
          <Route path="/garage" element={<GaragePage />} />
          <Route path="/garage/vehicles/:id" element={<VehicleDetailPage />} />
          <Route path="/garage/:category" element={<GaragePage />} />
          <Route path="/geofences" element={<GeofencesPage />} />
          <Route path="/employees" element={<EmployeesPage />} />
          <Route path="/employees/:id" element={<EmployeeProfilePage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/auto-reports" element={<AutoReportsPage />} />
          <Route path="/maintenance" element={<MaintenancePage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/customers/:id" element={<CustomerDetailPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/devices" element={<DevicesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/driver" element={<DriverDashboard />} />
          <Route path="/driver/trips" element={<DriverTripsPage />} />
          <Route path="/technical" element={<TechnicalDashboard />} />
          <Route path="/technical/vehicles" element={<TechnicalVehiclesPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
      <ConfirmHost />
    </HashRouter>
  );
}
