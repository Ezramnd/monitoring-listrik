import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import { DashboardLayout } from "@/components/layout/DashboardLayout";

import Dashboard from "@/pages/Dashboard";
// import ThreePhasePage from "@/pages/ThreePhasePage";
// import SinglePhasePage from "@/pages/SinglePhasePage";
import PM2120Page from "@/pages/PM2120Page";

import RemoteSerialPage from "@/pages/RemoteSerialPage";
import DeviceManagementPage from "@/pages/DeviceManagementPage";
import AlertsPage from "@/pages/AlertsPage";

function App() {
  return (
    <BrowserRouter>
      <DashboardLayout>
        <Routes>
          <Route
            path="/"
            element={<Navigate to="/dashboard" replace />}
          />

          <Route
            path="/dashboard"
            element={<Dashboard />}
          />

          {/* <Route
            path="/monitoring/1-phase"
            element={<SinglePhasePage />}
          />

          <Route
            path="/monitoring/3-phase"
            element={<ThreePhasePage />}
          /> */}
          <Route
            path="/monitoring/pm2120"
            element={<PM2120Page />}
          />
          <Route
            path="/remote-serial"
            element={<RemoteSerialPage />}
          />
          <Route
            path="/device-management"
            element={<DeviceManagementPage />}
          />
          <Route
            path="/alerts"
            element={<AlertsPage />}
          />
          <Route
            path="*"
            element={<Navigate to="/dashboard" replace />}
          />
        </Routes>
      </DashboardLayout>
    </BrowserRouter>
  );
}

export default App;