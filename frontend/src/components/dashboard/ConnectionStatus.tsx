import { Badge } from "@/components/ui/badge";

import type {
  DeviceConnectionStatus,
  MqttConnectionStatus,
} from "@/types/motor";

interface ConnectionStatusProps {
  backendConnected: boolean;
  mqttStatus: MqttConnectionStatus | null;
  deviceStatus: DeviceConnectionStatus;
  lastSeen: string | null;
}

export function ConnectionStatus({
  backendConnected,
  mqttStatus,
  deviceStatus,
  lastSeen,
}: ConnectionStatusProps) {
  const deviceColor = {
    ONLINE: "bg-green-500",
    OFFLINE: "bg-red-500",
    UNKNOWN: "bg-slate-500",
  };

  const mqttConnected =
    backendConnected && mqttStatus?.connected === true;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Backend Status */}
      <Badge
        variant={
          backendConnected
            ? "default"
            : "destructive"
        }
      >
        Backend:{" "}
        {backendConnected
          ? "Connected"
          : "Disconnected"}
      </Badge>

      {/* MQTT Broker Status */}
      <Badge
        variant={
          mqttConnected
            ? "default"
            : "destructive"
        }
      >
        MQTT Broker:{" "}
        {!backendConnected
          ? "Unknown"
          : mqttStatus?.state ?? "Unknown"}
      </Badge>

      {/* Device Status */}
      <Badge variant="outline">
        <span
          className={`mr-2 inline-block size-2 rounded-full ${
            deviceColor[deviceStatus]
          }`}
        />

        Device: {deviceStatus}
      </Badge>

      {/* Last Seen */}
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