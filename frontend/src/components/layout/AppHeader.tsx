import { Bell, WifiOff, Clock3 } from "lucide-react";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function AppHeader() {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-background px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <SidebarTrigger />

        <Separator orientation="vertical" className="h-5" />

        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold md:text-base">
            Dashboard Overview
          </h2>

          <p className="hidden text-xs text-muted-foreground sm:block">
            Three-Phase Star–Delta Motor
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden items-center gap-2 text-xs text-muted-foreground lg:flex">
          <Clock3 className="size-4" />
          <span>Last update: No data</span>
        </div>

        <Badge variant="secondary" className="gap-2">
          <WifiOff className="size-3.5" />
          <span className="hidden sm:inline">Device Offline</span>
          <span className="sm:hidden">Offline</span>
        </Badge>

        <Button variant="ghost" size="icon" aria-label="Notifications">
          <Bell className="size-5" />
        </Button>
      </div>
    </header>
  );
}