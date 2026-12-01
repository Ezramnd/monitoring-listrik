
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { socket } from "@/lib/socket";

const API_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000";

const OFFLINE_TIMEOUT = 5_000;
const FUTURE_TOLERANCE_MS = 5_000;

// ======================================
// SOCKET CONNECTION SUBSCRIPTION
// ======================================

function subscribeSocketConnection(
  onStoreChange: () => void
) {
  const handleConnect = () => {
    console.log("[PM2120] Socket connected");
    onStoreChange();
  };

  const handleDisconnect = () => {
    console.warn("[PM2120] Socket disconnected");
    onStoreChange();
  };

  socket.on("connect", handleConnect);
  socket.on("disconnect", handleDisconnect);

  return () => {
    socket.off("connect", handleConnect);
    socket.off("disconnect", handleDisconnect);
  };
}

const getSocketConnection = () => socket.connected;

const getServerSocketConnection = () => false;

// ======================================
// INTERFACES
// ======================================


// ======================================
// INTERFACES
// ======================================

// Nilai pengukuran boleh berupa angka atau null.
export type PM2120NullableNumber = number | null;

export interface PM2120Telemetry {
  recordId?: string;
  deviceId: string;
  timestamp: string;
  measurementType: "THREE_PHASE";

  electrical: {
    voltage: {
      l1n: PM2120NullableNumber;
      l2n: PM2120NullableNumber;
      l3n: PM2120NullableNumber;

      l12: PM2120NullableNumber;
      l23: PM2120NullableNumber;
      l31: PM2120NullableNumber;
    };

    current: {
      l1: PM2120NullableNumber;
      l2: PM2120NullableNumber;
      l3: PM2120NullableNumber;
      neutral: PM2120NullableNumber;
    };

    activePower: {
      l1: PM2120NullableNumber;
      l2: PM2120NullableNumber;
      l3: PM2120NullableNumber;
      total: PM2120NullableNumber;
    };

    activeEnergyTotal: PM2120NullableNumber;

    // Optional while older ESP32 firmware is still deployed.
    frequency?: PM2120NullableNumber;

    truePowerFactor: {
      l1: PM2120NullableNumber;
      l2: PM2120NullableNumber;
      l3: PM2120NullableNumber;
      total: PM2120NullableNumber;
    };
  };
}

export interface StoredPM2120Data {
  telemetry: PM2120Telemetry;
  receivedAt: string;
}


export interface StoredPM2120Data {
  telemetry: PM2120Telemetry;
  receivedAt: string;
}

// ======================================
// CUSTOM HOOK
// ======================================

export function usePM2120Realtime(
  deviceId: string
) {
  const [data, setData] =
    useState<StoredPM2120Data | null>(null);

  const [history, setHistory] =
    useState<StoredPM2120Data[]>([]);

  const lastLiveReceivedAtRef = useRef<number | null>(null);

  const connected = useSyncExternalStore(
    subscribeSocketConnection,
    getSocketConnection,
    getServerSocketConnection
  );

  const [lastReceivedAt, setLastReceivedAt] =
    useState<number | null>(null);

  const [now, setNow] = useState(0);

  useEffect(() => {
    let active = true;

    // ======================================
    // UPDATE DATA
    // ======================================

    function updateData(
      incoming: StoredPM2120Data,
      isLive = false
    ) {
      if (
        !active ||
        incoming.telemetry.deviceId !== deviceId
      ) {
        return;
      }

      const currentTime = Date.now();

      // Defensive client-side check. The backend should already filter
      // stale records, but the dashboard must not mark delayed data as live.
      if (isLive) {
        const sampleTime = Date.parse(incoming.telemetry.timestamp);
        const sampleAge = currentTime - sampleTime;

        if (
          !Number.isFinite(sampleTime) ||
          sampleAge > OFFLINE_TIMEOUT ||
          sampleAge < -FUTURE_TOLERANCE_MS
        ) {
          console.warn(
            "[PM2120] Ignoring stale/future realtime event:",
            incoming.telemetry.recordId,
            "ageMs:",
            sampleAge
          );
          return;
        }
      }

      setNow(currentTime);

      setData((previous) => {
        if (
          previous &&
          Date.parse(incoming.telemetry.timestamp) <
            Date.parse(previous.telemetry.timestamp)
        ) {
          return previous;
        }

        return incoming;
      });

      
  if (isLive) {
    const previousLiveAt = lastLiveReceivedAtRef.current;

    const startsNewSession =
      previousLiveAt === null ||
      currentTime - previousLiveAt >= OFFLINE_TIMEOUT;

    lastLiveReceivedAtRef.current = currentTime;

    setLastReceivedAt(currentTime);

    setHistory((previous) => {
      const base = startsNewSession ? [] : previous;

      const incomingKey =
        incoming.telemetry.recordId ??
        `${incoming.telemetry.deviceId}-${incoming.telemetry.timestamp}`;

      const exists = base.some((item) => {
        const itemKey =
          item.telemetry.recordId ??
          `${item.telemetry.deviceId}-${item.telemetry.timestamp}`;

        return itemKey === incomingKey;
      });

      if (exists) return base;

      return [incoming, ...base].slice(0, 20);
    });
  }else {
    setLastReceivedAt((previous) => {
      return (
        previous ??
        new Date(incoming.receivedAt).getTime()
      );
    });
  }
}

    // ======================================
    // INITIAL DATA FROM SOCKET.IO
    // ======================================

    function handleInitial(
      items: StoredPM2120Data[]
    ) {
      const selected = items.find(
        (item) =>
          item.telemetry.deviceId === deviceId
      );

      if (selected) {
        updateData(selected);
      }
    }

    // ======================================
    // REALTIME UPDATE
    // ======================================

    function handleUpdate(
      incoming: StoredPM2120Data
    ) {
      updateData(incoming, true);

      console.log(
        "[PM2120] Realtime update:",
        incoming.telemetry.deviceId,
        incoming.telemetry.electrical.activePower.total
      );
    }

    // ======================================
    // FETCH INITIAL DATA FROM REST API
    // ======================================

    async function fetchInitialData() {
      try {
        const response = await fetch(
          `${API_URL}/api/pm2120/${deviceId}`
        );

        if (!response.ok) {
          if (response.status !== 404) {
            console.error(
              "[PM2120] API error:",
              response.status
            );
          }

          return;
        }

        const result: StoredPM2120Data =
          await response.json();

        if (active) {
          updateData(result);
        }
      } catch (error) {
        console.error(
          "[PM2120] Failed to fetch initial data:",
          error
        );
      }
    }

    // ======================================
    // REGISTER SOCKET LISTENERS
    // ======================================

    socket.on(
      "pm2120:initial",
      handleInitial
    );

    socket.on(
      "pm2120:update",
      handleUpdate
    );

    // ======================================
    // INITIALIZATION
    // ======================================

    // REST API sebagai fallback apabila
    // event initial Socket.IO terlewat.
    void fetchInitialData();

    // ======================================
    // UPDATE CURRENT TIME
    // ======================================

    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    // ======================================
    // CLEANUP
    // ======================================

    return () => {
      active = false;

      window.clearInterval(timer);

      socket.off(
        "pm2120:initial",
        handleInitial
      );

      socket.off(
        "pm2120:update",
        handleUpdate
      );
    };
  }, [deviceId]);

  
  // ======================================
  // DEVICE ONLINE STATUS
  // ======================================

      
    
  // ======================================
  // DEVICE ONLINE STATUS
  // ======================================

  // Menghitung waktu sejak data terakhir diterima
  const receiveAge =
    lastReceivedAt !== null
      ? now - lastReceivedAt
      : Infinity;

  const sampleTimestamp = data
    ? Date.parse(data.telemetry.timestamp)
    : Number.NaN;

  const sampleAge = now - sampleTimestamp;

  const isSampleFresh =
    Number.isFinite(sampleTimestamp) &&
    sampleAge >= -FUTURE_TOLERANCE_MS &&
    sampleAge < OFFLINE_TIMEOUT;

  const isOnline =
    lastReceivedAt !== null &&
    receiveAge >= 0 &&
    receiveAge < OFFLINE_TIMEOUT &&
    isSampleFresh;

  const displayHistory = isOnline ? history : [];

  // ======================================
  // DISPLAY DATA
  // ======================================

  const displayData = isOnline ? data : null;

  return {
    data: displayData,
    history: displayHistory,
    connected,
    isOnline,
    lastReceivedAt,
  };
  
}
