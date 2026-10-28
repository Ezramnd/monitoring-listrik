import { useEffect, useState } from "react";
import { io } from "socket.io-client";

import type {
  PowerChartPoint,
  StoredPowerData,
} from "../types/power";

const API_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000";

const DEVICE_ID = "PZEM-001";

interface PowerActivity {
  deviceId: string;
}

const MAX_CHART_POINTS = 60;
const OFFLINE_TIMEOUT = 30000;

export function usePowerMonitoring() {
  const [powerData, setPowerData] =
    useState<StoredPowerData | null>(null);

  const [chartData, setChartData] =
    useState<PowerChartPoint[]>([]);

  const [connected, setConnected] = useState(false);

  const [lastReceivedAt, setLastReceivedAt] =
    useState<number | null>(null);

  const [now, setNow] = useState<number>(0);

  const [stableOnline, setStableOnline] = useState(false);

  useEffect(() => {
    let active = true;

    const socket = io(API_URL);

    function handlePowerUpdate(
      data: StoredPowerData,
      isLiveUpdate = false
    ) {
      if (!active || data.telemetry.deviceId !== DEVICE_ID) {
        return;
      }

      setPowerData(data);

      if (isLiveUpdate) {
        setLastReceivedAt(Date.now());
      } else {
        setLastReceivedAt((previous) => {
          // Data awal tidak boleh menggantikan waktu
          // penerimaan telemetry realtime.
          if (previous !== null) {
            return previous;
          }

          return new Date(data.receivedAt).getTime();
        });
      }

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

    function handleLiveUpdate(data: StoredPowerData) {
      handlePowerUpdate(data, true);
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

      // Tunggu telemetry baru setelah koneksi tersambung.
      setLastReceivedAt(null);
    }

    function handlePowerActivity(data: PowerActivity) {
      if (!active || data.deviceId !== DEVICE_ID) {
        return;
      }

      // Waktu aktivitas dihitung saat event diterima browser.
      setLastReceivedAt(Date.now());
    }

    function handleDisconnect() {
      setConnected(false);
    }

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);

    socket.on("power:initial", handleInitialData);
    socket.on("power:update", handleLiveUpdate);
    socket.on("power:activity", handlePowerActivity);
   
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      active = false;

      window.clearInterval(timer);

      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("power:initial", handleInitialData);
      socket.off("power:update", handleLiveUpdate);
      socket.off("power:activity", handlePowerActivity);

      socket.disconnect();
    };
  }, []);

  const detectedOnline =
    connected &&
    now > 0 &&
    lastReceivedAt !== null &&
    now - lastReceivedAt >= 0 &&
    now - lastReceivedAt < OFFLINE_TIMEOUT;

  useEffect(() => {
    // Jika perangkat terdeteksi ONLINE,
    // langsung ubah status menjadi ONLINE.
    if (detectedOnline) {
      const timer = window.setTimeout(() => {
        setStableOnline(true);
      }, 0);

      return () => window.clearTimeout(timer);
    }

    // Jika perangkat terdeteksi OFFLINE,
    // tunggu 5 detik sebelum mengubah status.
    const timer = window.setTimeout(() => {
      setStableOnline(false);
    }, 5000);

    // Batalkan perubahan OFFLINE jika perangkat
    // kembali ONLINE sebelum 5 detik.
    return () => window.clearTimeout(timer);
  }, [detectedOnline]);

  const isOnline = stableOnline;

  return {
    powerData,
    chartData,
    connected,
    isOnline,
  };
}