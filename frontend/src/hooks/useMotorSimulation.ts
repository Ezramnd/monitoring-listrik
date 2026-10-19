import { useEffect, useState } from "react";

import type { MotorChartData } from "@/types/motor";

const MAX_DATA_POINTS = 60;

function randomVariation(base: number, variation: number) {
  return base + (Math.random() - 0.5) * variation;
}

function generateSample(): MotorChartData {
  return {
    timestamp: new Date().toLocaleTimeString("id-ID", {
      hour12: false,
    }),

    voltage: {
      rs: randomVariation(380, 3),
      st: randomVariation(381, 3),
      tr: randomVariation(379, 3),
    },

    current: {
      r: randomVariation(12.5, 0.8),
      s: randomVariation(12.3, 0.8),
      t: randomVariation(12.7, 0.8),
    },

    activePower: randomVariation(7.2, 0.4),
  };
}

export function useMotorSimulation() {
  const [history, setHistory] = useState<MotorChartData[]>([]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const newSample = generateSample();

      setHistory((previous) => {
        const updated = [...previous, newSample];

        return updated.slice(-MAX_DATA_POINTS);
      });
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  return history;
}