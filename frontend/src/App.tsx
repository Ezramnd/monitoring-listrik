import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import { AuthProvider } from "@/context/AuthContext";
import { RequireRole } from "@/components/auth/RequireRole";
import { DashboardLayout } from "@/components/layout/DashboardLayout";

import Dashboard from "@/pages/Dashboard";
import PM2120Page from "@/pages/PM2120Page";
import RemoteSerialPage from "@/pages/RemoteSerialPage";
import DeviceManagementPage from "@/pages/DeviceManagementPage";
import AlertsPage from "@/pages/AlertsPage";
import LoginPage from "@/pages/LoginPage";
import AdminUsersPage from "@/pages/AdminUsersPage";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<DashboardLayout />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="monitoring/pm2120" element={<PM2120Page />} />
            <Route path="alerts" element={<AlertsPage />} />

            <Route
              path="remote-serial"
              element={(
                <RequireRole roles={["admin", "technician"]}>
                  <RemoteSerialPage />
                </RequireRole>
              )}
            />
            <Route
              path="device-management"
              element={(
                <RequireRole roles={["admin", "technician"]}>
                  <DeviceManagementPage />
                </RequireRole>
              )}
            />
            <Route
              path="admin/users"
              element={(
                <RequireRole roles={["admin"]}>
                  <AdminUsersPage />
                </RequireRole>
              )}
            />

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
