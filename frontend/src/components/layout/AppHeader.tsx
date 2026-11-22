import { Bell, Clock3 } from "lucide-react";

import { useLocation } from "react-router-dom";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";

const pageInformation: Record<
  string,
  {
    title: string;
    description: string;
  }
> = {
  "/dashboard": {
    title: "Dashboard Overview",
    description: "IPSRS Electrical Monitoring System",
  },

  "/monitoring/1-phase": {
    title: "Single Phase Monitoring",
    description: "PZEM-004T V4.0 Real-Time Monitoring",
  },

  "/monitoring/3-phase": {
    title: "Three Phase Monitoring",
    description: "Three-Phase Star–Delta Motor",
  },
  "/monitoring/pm2120": {
    title: "PM2120 Power Meter",
    description: "Three-Phase Power Meter Monitoring",
  },
  "/device-management": {
    title: "Device Management",
    description: "ESP32 Firmware OTA and Wireless File Upload",
  },
};

export function AppHeader() {
  const location = useLocation();

  const currentPage =
    pageInformation[location.pathname] ??
    pageInformation["/dashboard"];

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-background px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <SidebarTrigger />

        <Separator
          orientation="vertical"
          className="h-5"
        />

        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold md:text-base">
            {currentPage.title}
          </h2>

          <p className="hidden text-xs text-muted-foreground sm:block">
            {currentPage.description}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden items-center gap-2 text-xs text-muted-foreground lg:flex">
          <Clock3 className="size-4" />

          <span>
            Real-Time Monitoring
          </span>
        </div>

        <Button
          variant="ghost"
          size="icon"
          aria-label="Notifications"
        >
          <Bell className="size-5" />
        </Button>
      </div>
    </header>
  );
}