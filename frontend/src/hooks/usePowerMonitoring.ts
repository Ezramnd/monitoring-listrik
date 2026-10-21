import { useEffect, useState } from "react";
import { io } from "socket.io-client";

import type {
  PowerChartPoint,
  StoredPowerData,
} from "../types/power";

const API_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000";

const DEVICE_ID = "PZEM-001";

const MAX_CHART_POINTS = 60;
const OFFLINE_TIMEOUT = 10000;

export function usePowerMonitoring() {
  const [powerData, setPowerData] =
    useState<StoredPowerData | null>(null);

  const [chartData, setChartData] =
    useState<PowerChartPoint[]>([]);

  const [connected, setConnected] = useState(false);

  const [lastReceivedAt, setLastReceivedAt] =
    useState<number | null>(null);

  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    let active = true;

    const socket = io(API_URL);

    function handlePowerUpdate(data: StoredPowerData) {
      if (!active || data.telemetry.deviceId !== DEVICE_ID) {
        return;
      }

      setPowerData(data);
      setLastReceivedAt(
        new Date(data.receivedAt).getTime()
        );

      const electrical = data.telemetry.electrical;

      const point: PowerChartPoint = {
        timestamp: data.telemetry.timestamp,
        voltage: electrical.voltage,
        current: electrical.current,
        activePower: electrical.activePower,
      };

      setChartData((previous) => [
        ...previous.slice(-(MAX_CHART_POINTS - 1)),
        point,
      ]);
    }

    async function fetchInitialData() {
      try {
        const response = await fetch(
          `${API_URL}/api/power/${DEVICE_ID}`
        );

        if (!response.ok) return;

        const data: StoredPowerData = await response.json();

        handlePowerUpdate(data);
      } catch (error) {
        console.error("[POWER] Initial fetch failed:", error);
      }
    }

    void fetchPowerHistory();

    void fetchInitialData();

    async function fetchPowerHistory() {
    try {
        const response = await fetch(
        `${API_URL}/api/power/${DEVICE_ID}/history?limit=60`
        );

        if (!response.ok) return;

        const result: {
        data: Array<{
            timestamp: string;
            electrical: {
            voltage: number;
            current: number;
            activePower: number;
            };
        }>;
        } = await response.json();

        if (!active) return;

        setChartData(
        result.data.map((item) => ({
            timestamp: item.timestamp,
            voltage: item.electrical.voltage,
            current: item.electrical.current,
            activePower: item.electrical.activePower,
        }))
        );
    } catch (error) {
        console.error(
        "[POWER] Failed to fetch history:",
        error
        );
    }
    }

    function handleInitialData(data: StoredPowerData[]) {
      const device = data.find(
        (item) => item.telemetry.deviceId === DEVICE_ID
      );

      if (device) {
        handlePowerUpdate(device);
      }
    }

    function handleConnect() {
      setConnected(true);
    }

    function handleDisconnect() {
      setConnected(false);
    }

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);

    socket.on("power:initial", handleInitialData);
    socket.on("power:update", handlePowerUpdate);

    void fetchInitialData();

    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      active = false;

      window.clearInterval(timer);

      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("power:initial", handleInitialData);
      socket.off("power:update", handlePowerUpdate);

      socket.disconnect();
    };
  }, []);

  const isOnline =
    connected &&
    now > 0 &&
    lastReceivedAt !== null &&
    now - lastReceivedAt >= 0 &&
    now - lastReceivedAt < OFFLINE_TIMEOUT;

  return {
    powerData,
    chartData,
    connected,
    isOnline,
  };
}