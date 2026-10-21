import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import { DashboardLayout } from "@/components/layout/DashboardLayout";

import Dashboard from "@/pages/Dashboard";
import SinglePhasePage from "@/pages/SinglePhasePage";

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

          <Route
            path="/monitoring/1-phase"
            element={<SinglePhasePage />}
          />

          <Route
            path="/monitoring/3-phase"
            element={<Dashboard />}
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