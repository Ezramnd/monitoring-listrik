import {
  useEffect,
  useState,
} from "react";

import { socket } from "@/lib/socket";

import type {
  MotorMonitoringData,
  MotorChartData,
  StoredMotorData,
  DeviceConnectionStatus,
} from "@/types/motor";

const MAX_HISTORY = 60;
const OFFLINE_TIMEOUT = 10_000;

function toChartData(
  motor: MotorMonitoringData
): MotorChartData {
  return {
    timestamp: new Date(
      motor.timestamp
    ).toLocaleTimeString("id-ID", {
      hour12: false,
    }),

    voltage: motor.electrical.voltage,
    current: motor.electrical.current,
    activePower: motor.electrical.activePower,
  };
}

export function useMotorRealtime(deviceId: string) {
  const [motor, setMotor] =
    useState<MotorMonitoringData | null>(null);

  const [history, setHistory] =
    useState<MotorChartData[]>([]);

  const [connected, setConnected] =
    useState(socket.connected);

  const [lastSeen, setLastSeen] =
    useState<string | null>(null);

  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    function handleConnect() {
      setConnected(true);
    }

    function handleDisconnect() {
      setConnected(false);
    }

    function handleInitial(
      motors: StoredMotorData[]
    ) {
      const selected = motors.find(
        (item) => item.telemetry.deviceId === deviceId
      );

      if (!selected) {
        setMotor(null);
        setLastSeen(null);
        return;
      }

      setMotor(selected.telemetry);
      setLastSeen(selected.receivedAt);
    }

    function handleUpdate(data: StoredMotorData) {
      if (data.telemetry.deviceId !== deviceId) {
        return;
      }

      setMotor(data.telemetry);
      setLastSeen(data.receivedAt);

      setHistory((previous) => {
        const updated = [
          ...previous,
          toChartData(data.telemetry),
        ];

        return updated.slice(-MAX_HISTORY);
      });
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

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  let deviceStatus: DeviceConnectionStatus = "UNKNOWN";

    if (!connected) {
    deviceStatus = "OFFLINE";
    } else if (lastSeen && now !== null) {
    const lastSeenTime = new Date(lastSeen).getTime();
    const elapsed = now - lastSeenTime;

    if (Number.isFinite(elapsed) && elapsed >= 0) {
        deviceStatus =
        elapsed <= OFFLINE_TIMEOUT
            ? "ONLINE"
            : "OFFLINE";
    } else {
        deviceStatus = "UNKNOWN";
    }
    }

  return {
    motor,
    history,
    connected,
    deviceStatus,
    lastSeen,
  };
}