
import {
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

import { socket } from "@/lib/socket";

const API_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000";

const OFFLINE_TIMEOUT = 10_000;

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

export interface PM2120Telemetry {
  recordId?: string;
  deviceId: string;
  timestamp: string;
  measurementType: "THREE_PHASE";

  electrical: {
    voltage: {
      l1n: number;
      l2n: number;
      l3n: number;
      l12: number;
      l23: number;
      l31: number;
    };

    current: {
      l1: number;
      l2: number;
      l3: number;
      neutral: number;
    };

    activePower: {
      l1: number;
      l2: number;
      l3: number;
      total: number;
    };

    activeEnergyTotal: number;

    truePowerFactor: {
      l1: number;
      l2: number;
      l3: number;
      total: number;
    };
  };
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
        setLastReceivedAt(currentTime);
      } else {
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

  const isOnline =
    connected &&
    lastReceivedAt !== null &&
    now - lastReceivedAt >= 0 &&
    now - lastReceivedAt < OFFLINE_TIMEOUT;

  return {
    data,
    connected,
    isOnline,
    lastReceivedAt,
  };
}
