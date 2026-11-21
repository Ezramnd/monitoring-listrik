import { useEffect, useState } from "react";

import type {
  ChartRange,
  HistoricalChartPoint,
  PowerChartResponse,
} from "@/types/power";

const API_URL =
  import.meta.env.VITE_API_URL ??
  "http://10.82.3.98:3000";

const DEVICE_ID = "PZEM-001";

export function usePowerHistory(
  range: ChartRange
) {
  const [data, setData] = useState<
    HistoricalChartPoint[]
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
          `${API_URL}/api/power/${DEVICE_ID}/chart?range=${range}`,
          {
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error(
            `HTTP ${response.status}`
          );
        }

        const result: PowerChartResponse =
          await response.json();

        if (!controller.signal.aborted) {
          setData(result.data);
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
  }, [range]);

  return {
    data,
    loading,
    error,
  };
}