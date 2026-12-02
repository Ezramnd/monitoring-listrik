import {
  AlertTriangle,
  Clock3,
  Gauge,
  LayoutDashboard,
  Settings,
  Terminal,
  Cpu,
} from "lucide-react";

import { NavLink, useLocation, } from "react-router-dom";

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

import logo_sidebar from '/src/assets/logo_ipsrs.jpeg';

const mainNavigation = [
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    url: "/dashboard",
  },
];

const monitoringNavigation = [
  {
    title: "AC Central IGD",
    icon: Gauge,
    url: "/monitoring/pm2120",
  },
];

const diagnosticsNavigation = [
  {
    title: "Remote Serial Monitor",
    icon: Terminal,
    url: "/remote-serial",
  },
];

const managementNavigation = [
  {
    title: "Device Management",
    icon: Cpu,
    url: "/device-management",
  },
];

const alertsNavigation = [
  {
    title: "Alerts",
    icon: AlertTriangle,
    url: "/alerts",
  },
];

const futureNavigation = [
  {
    title: "History",
    icon: Clock3,
  },
  {
    title: "Settings",
    icon: Settings,
  },
];

export function AppSidebar() {
  const location = useLocation();
  
  return (
    <Sidebar collapsible="icon">
      {/* HEADER */}
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-3 px-2 py-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
            <img 
              src={logo_sidebar} 
              alt="Icon" 
              className="size-10 object-contain" 
            />
          </div>

          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <h1 className="truncate text-sm font-bold">
              IPSRS MONITORING
            </h1>

            <p className="text-xs text-muted-foreground">
              Electrical Monitoring System
            </p>
          </div>
        </div>
      </SidebarHeader>

      {/* CONTENT */}
      <SidebarContent>
        {/* DASHBOARD */}
        <SidebarGroup>
          <SidebarGroupLabel>Overview</SidebarGroupLabel>

          <SidebarGroupContent>
            <SidebarMenu>
              {mainNavigation.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    render={
                      <NavLink to={item.url} end />
                    }
                    tooltip={item.title}
                    isActive={location.pathname === item.url}
                    className="data-[active=true]:bg-sidebar-accent"
                  >
                    <item.icon className="size-4" />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* MONITORING */}
        <SidebarGroup>
          <SidebarGroupLabel>
            Electrical Monitoring
          </SidebarGroupLabel>

          <SidebarGroupContent>
            <SidebarMenu>
              {monitoringNavigation.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    render={<NavLink to={item.url} />}
                    tooltip={item.title}
                    isActive={location.pathname === item.url}
                  >
                    <item.icon className="size-4" />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

                {/* DIAGNOSTICS */}

        <SidebarGroup>

          <SidebarGroupLabel>
            Diagnostics
          </SidebarGroupLabel>

          <SidebarGroupContent>

            <SidebarMenu>

              {diagnosticsNavigation.map((item) => (

                <SidebarMenuItem key={item.title}>

                  <SidebarMenuButton
                    render={<NavLink to={item.url} />}
                    tooltip={item.title}
                    isActive={
                      location.pathname === item.url
                    }
                  >

                    <item.icon className="size-4" />

                    <span>{item.title}</span>

                  </SidebarMenuButton>

                </SidebarMenuItem>

              ))}

            </SidebarMenu>

          </SidebarGroupContent>

        </SidebarGroup>

        {/* DEVICE MANAGEMENT */}

      <SidebarGroup>

        <SidebarGroupLabel>
          Device Management
        </SidebarGroupLabel>

        <SidebarGroupContent>

          <SidebarMenu>

            {managementNavigation.map((item) => (

              <SidebarMenuItem key={item.title}>

                <SidebarMenuButton
                  render={<NavLink to={item.url} />}
                  tooltip={item.title}
                  isActive={location.pathname === item.url}
                >

                  <item.icon className="size-4" />

                  <span>{item.title}</span>

                </SidebarMenuButton>

              </SidebarMenuItem>

            ))}

          </SidebarMenu>

        </SidebarGroupContent>

      </SidebarGroup>

      {/* ALERTS */}

      <SidebarGroup>
        <SidebarGroupLabel>Monitoring Events</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {alertsNavigation.map((item) => (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  render={<NavLink to={item.url} />}
                  tooltip={item.title}
                  isActive={location.pathname === item.url}
                >
                  <item.icon className="size-4" />
                  <span>{item.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>

      {/* FUTURE FEATURES */}

      <SidebarGroup>

        <SidebarGroupLabel>
          Coming Soon
        </SidebarGroupLabel>

          <SidebarGroupContent>
            <SidebarMenu>
              {futureNavigation.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    disabled
                    tooltip={`${item.title} (Coming Soon)`}
                  >
                    <item.icon className="size-4" />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* FOOTER */}
      <SidebarFooter className="border-t border-sidebar-border">
        <div className="px-2 py-3 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
          <p>IPSRS Electrical Monitoring</p>
          <p>Version 1.1.0</p>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}