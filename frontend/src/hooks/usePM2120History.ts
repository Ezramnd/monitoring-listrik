
import { useEffect, useState } from "react";
import { socket } from "@/lib/socket";

const API_URL =
  import.meta.env.VITE_API_URL ??
  "http://localhost:3000";

const PAGE_SIZE = 50;

export interface PM2120HistoryRow {
  id: number;
  recordId: string | null;
  deviceId: string;
  timestamp: string;
  receivedAt: string;

  measurementType: "THREE_PHASE";

  electrical: {
    voltage: {
      l1n: number | null;
      l2n: number | null;
      l3n: number | null;
      l12: number | null;
      l23: number | null;
      l31: number | null;
    };

    current: {
      l1: number | null;
      l2: number | null;
      l3: number | null;
      neutral: number | null;
    };

    activePower: {
      l1: number | null;
      l2: number | null;
      l3: number | null;
      total: number | null;
    };

    activeEnergyTotal: number | null;
    frequency: number | null;

    truePowerFactor: {
      l1: number | null;
      l2: number | null;
      l3: number | null;
      total: number | null;
    };
  };
}

interface HistoryResponse {
  deviceId: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  count: number;
  data: PM2120HistoryRow[];
}

export function usePM2120History(
  deviceId: string
) {

  const [page, setPage] = useState(1);

  const [rows, setRows] =
    useState<PM2120HistoryRow[]>([]);

  const [total, setTotal] = useState(0);

  const [totalPages, setTotalPages] = useState(0);

  const [loading, setLoading] = useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [refreshKey, setRefreshKey] =
    useState(0);

  useEffect(() => {

    const controller = new AbortController();

    async function fetchHistory() {

      setLoading(true);
      setError(null);

      try {

        const url =
          `${API_URL}/api/pm2120/${encodeURIComponent(deviceId)}/history` +
          `?page=${page}&pageSize=${PAGE_SIZE}`;

        const response = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(
            `HTTP ${response.status}`
          );
        }

        const result: HistoryResponse =
          await response.json();

        setRows(result.data);
        setTotal(result.total);
        setTotalPages(result.totalPages);

      } catch (err) {

        if (
          err instanceof Error &&
          err.name === "AbortError"
        ) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Gagal mengambil data MySQL"
        );

      } finally {

        if (!controller.signal.aborted) {
          setLoading(false);
        }

      }

    }

    void fetchHistory();

    return () => {
      controller.abort();
    };

  }, [deviceId, page, refreshKey]);

  function refresh() {
    setRefreshKey((previous) => previous + 1);
  }

  useEffect(() => {

  const handleHistoryChanged = (
    event: { deviceId: string }
  ) => {

    if (event.deviceId === deviceId) {

      setRefreshKey(
        previous => previous + 1
      );

    }

  };

  socket.on(
    "pm2120:history:changed",
    handleHistoryChanged
  );

  return () => {

    socket.off(
      "pm2120:history:changed",
      handleHistoryChanged
    );

  };

}, [deviceId]);

  return {
    rows,
    total,
    totalPages,
    page,
    pageSize: PAGE_SIZE,
    loading,
    error,
    setPage,
    refresh,
  };
 
}

