import { useEffect, useState } from "react";

import type {
  PowerHistoryRecord,
  PowerHistoryTableResponse,
} from "@/types/power";

const API_URL =
  import.meta.env.VITE_API_URL ??
  "http://localhost:3000";

const DEVICE_ID = "PZEM-001";

export function usePowerHistoryTable() {
  const [data, setData] = useState<
    PowerHistoryRecord[]
  >([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<
    string | null
  >(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadHistory() {
      try {
        const response = await fetch(
          `${API_URL}/api/power/${DEVICE_ID}/history?limit=100`,
          {
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error(
            `HTTP ${response.status}`
          );
        }

        const result: PowerHistoryTableResponse =
          await response.json();

        if (!controller.signal.aborted) {
          // Backend mengembalikan urutan lama -> baru.
          // Tabel menampilkan data terbaru terlebih dahulu.
          setData([...result.data].reverse());

          setError(null);
        }
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Failed to load history"
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadHistory();

    const interval = window.setInterval(() => {
      void loadHistory();
    }, 30000);

    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, []);

  return {
    data,
    loading,
    error,
  };
}