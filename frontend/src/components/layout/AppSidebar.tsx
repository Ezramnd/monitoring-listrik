import {
  AlertTriangle,
  Clock3,
  Gauge,
  LayoutDashboard,
  Settings,
  Terminal,
  Cpu,
  Users,
  ShieldCheck,
  LogIn,
  LogOut,
} from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import logo_sidebar from "/src/assets/logo_ipsrs.jpeg";

const mainNavigation = [
  { title: "Dashboard", icon: LayoutDashboard, url: "/dashboard" },
];
const monitoringNavigation = [
  { title: "AC Central IGD", icon: Gauge, url: "/monitoring/pm2120" },
];
const diagnosticsNavigation = [
  { title: "Remote Serial Monitor", icon: Terminal, url: "/remote-serial" },
];
const managementNavigation = [
  { title: "Device Management", icon: Cpu, url: "/device-management" },
];
const alertsNavigation = [
  { title: "Alerts", icon: AlertTriangle, url: "/alerts" },
];
const futureNavigation = [
  { title: "History", icon: Clock3 },
  { title: "Settings", icon: Settings },
];

export function AppSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [logoutError, setLogoutError] = useState("");
  const isStaff = user?.role === "admin" || user?.role === "technician";
  const isAdmin = user?.role === "admin";

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-3 px-2 py-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
            <img src={logo_sidebar} alt="IPSRS" className="size-10 object-contain" />
          </div>
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <h1 className="truncate text-sm font-bold">IPSRS MONITORING</h1>
            <p className="text-xs text-muted-foreground">Electrical Monitoring System</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Overview</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainNavigation.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton render={<NavLink to={item.url} end />} tooltip={item.title} isActive={location.pathname === item.url} className="data-[active=true]:bg-sidebar-accent">
                    <item.icon className="size-4" /><span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Electrical Monitoring</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {monitoringNavigation.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton render={<NavLink to={item.url} />} tooltip={item.title} isActive={location.pathname === item.url}>
                    <item.icon className="size-4" /><span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {isStaff && (
          <>
            <SidebarGroup>
              <SidebarGroupLabel>Diagnostics</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {diagnosticsNavigation.map((item) => (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton render={<NavLink to={item.url} />} tooltip={item.title} isActive={location.pathname === item.url}>
                        <item.icon className="size-4" /><span>{item.title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup>
              <SidebarGroupLabel>Device Management</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {managementNavigation.map((item) => (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton render={<NavLink to={item.url} />} tooltip={item.title} isActive={location.pathname === item.url}>
                        <item.icon className="size-4" /><span>{item.title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        )}

        <SidebarGroup>
          <SidebarGroupLabel>Monitoring Events</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {alertsNavigation.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton render={<NavLink to={item.url} />} tooltip={item.title} isActive={location.pathname === item.url}>
                    <item.icon className="size-4" /><span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Administration</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton render={<NavLink to="/admin/users" />} tooltip="Manajemen Akun" isActive={location.pathname === "/admin/users"}>
                    <Users className="size-4" /><span>Manajemen Akun</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <SidebarGroup>
          <SidebarGroupLabel>Coming Soon</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {futureNavigation.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton disabled tooltip={`${item.title} (Coming Soon)`}>
                    <item.icon className="size-4" /><span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <div className="space-y-1 px-2 py-3 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
          {user && (
            <div className="mb-2 flex items-center gap-2 text-foreground">
              {isAdmin ? <ShieldCheck className="size-3.5" /> : <Users className="size-3.5" />}
              <span className="truncate">{user.displayName}</span>
            </div>
          )}
          <p>IPSRS Electrical Monitoring</p>
          <p>Version 1.1.0</p>
          {logoutError && <p className="mt-2 text-destructive">{logoutError}</p>}
        </div>
        {user ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mx-2 mb-3 w-[calc(100%-1rem)] group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:px-0"
            onClick={() => {
              void logout().then(() => navigate("/dashboard")).catch((error: unknown) => {
                setLogoutError(error instanceof Error ? error.message : "Logout gagal.");
              });
            }}
            title="Logout"
          >
            <LogOut className="size-4" />
            <span className="group-data-[collapsible=icon]:hidden">Logout</span>
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            className="mx-2 mb-3 w-[calc(100%-1rem)] group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:px-0"
            onClick={() => navigate("/login")}
            title="Login Admin / Technician"
          >
            <LogIn className="size-4" />
            <span className="group-data-[collapsible=icon]:hidden">Login Admin / Technician</span>
          </Button>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
