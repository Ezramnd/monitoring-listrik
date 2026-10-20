import { useEffect, useState } from "react";

import { socket } from "@/lib/socket";

import type {
  MqttConnectionStatus,
} from "@/types/motor";

export function useMqttStatus() {
  const [mqttStatus, setMqttStatus] =
    useState<MqttConnectionStatus | null>(null);

  useEffect(() => {
    function handleMqttStatus(
      status: MqttConnectionStatus
    ) {
      setMqttStatus(status);
    }

    function handleDisconnect() {
      setMqttStatus(null);
    }

    socket.on("mqtt:status", handleMqttStatus);
    socket.on("disconnect", handleDisconnect);

    return () => {
      socket.off("mqtt:status", handleMqttStatus);
      socket.off("disconnect", handleDisconnect);
    };
  }, []);

  return mqttStatus;
}