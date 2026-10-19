import { Badge } from "@/components/ui/badge";

import type {
  DeviceConnectionStatus,
} from "@/types/motor";

interface ConnectionStatusProps {
  backendConnected: boolean;
  deviceStatus: DeviceConnectionStatus;
  lastSeen: string | null;
}

export function ConnectionStatus({
  backendConnected,
  deviceStatus,
  lastSeen,
}: ConnectionStatusProps) {
  const deviceColor = {
    ONLINE: "bg-green-500",
    OFFLINE: "bg-red-500",
    UNKNOWN: "bg-slate-500",
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge
        variant={
          backendConnected
            ? "default"
            : "destructive"
        }
      >
        Backend:
        {backendConnected
          ? " Connected"
          : " Disconnected"}
      </Badge>

      <Badge variant="outline">
        <span
          className={`mr-2 inline-block size-2 rounded-full ${
            deviceColor[deviceStatus]
          }`}
        />

        Device: {deviceStatus}
      </Badge>

      {lastSeen && (
        <Badge variant="secondary">
          Last Seen:{" "}
          {new Date(lastSeen).toLocaleTimeString(
            "id-ID",
            {
              hour12: false,
            }
          )}
        </Badge>
      )}
    </div>
  );
}