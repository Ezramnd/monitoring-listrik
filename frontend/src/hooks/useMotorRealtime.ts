import { useEffect, useState } from "react";

import { socket } from "@/lib/socket";

import type { MotorMonitoringData } from "@/types/motor";

export function useMotorRealtime(deviceId: string) {
  const [motor, setMotor] =
    useState<MotorMonitoringData | null>(null);

  const [connected, setConnected] = useState(socket.connected);

  useEffect(() => {
    function handleConnect() {
      setConnected(true);
    }

    function handleDisconnect() {
      setConnected(false);
    }

    function handleInitial(motors: MotorMonitoringData[]) {
      const selectedMotor = motors.find(
        (item) => item.deviceId === deviceId
      );

      setMotor(selectedMotor ?? null);
    }

    function handleUpdate(data: MotorMonitoringData) {
      if (data.deviceId !== deviceId) {
        return;
      }

      setMotor(data);
    }

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);

    socket.on("motor:initial", handleInitial);
    socket.on("motor:update", handleUpdate);

    socket.connect();

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);

      socket.off("motor:initial", handleInitial);
      socket.off("motor:update", handleUpdate);

      socket.disconnect();
    };
  }, [deviceId]);

  return {
    motor,
    connected,
  };
}