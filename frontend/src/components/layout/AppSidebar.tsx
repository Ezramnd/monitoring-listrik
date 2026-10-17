import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock3,
  Gauge,
  LayoutDashboard,
  Settings,
  Zap,
} from "lucide-react";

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

const navigationItems = [
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    url: "#dashboard",
  },
  {
    title: "Live Monitoring",
    icon: Activity,
    url: "#monitoring",
  },
  {
    title: "Electrical Analytics",
    icon: BarChart3,
    url: "#analytics",
  },
  {
    title: "Motor Events",
    icon: Gauge,
    url: "#events",
  },
  {
    title: "History",
    icon: Clock3,
    url: "#history",
  },
  {
    title: "Alerts",
    icon: AlertTriangle,
    url: "#alerts",
  },
  {
    title: "Settings",
    icon: Settings,
    url: "#settings",
  },
];

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-3 px-2 py-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Zap className="size-5" />
          </div>

          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <h1 className="truncate text-sm font-bold">
              MOTOR MONITORING
            </h1>

            <p className="text-xs text-muted-foreground">
              Three-Phase Star–Delta
            </p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Monitoring</SidebarGroupLabel>

          <SidebarGroupContent>
            <SidebarMenu>
              {navigationItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                        render={<a href={item.url} />}
                        tooltip={item.title}
                        isActive={item.title === "Dashboard"}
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

      <SidebarFooter className="border-t border-sidebar-border">
        <div className="px-2 py-3 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
          <p>Star–Delta Monitoring</p>
          <p>Version 1.0.0</p>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}