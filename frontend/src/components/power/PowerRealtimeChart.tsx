import ReactECharts from "echarts-for-react";

import type {
  ChartRange,
  PowerChartPoint,
} from "@/types/power";

interface PowerRealtimeChartProps {
  title: string;
  data: PowerChartPoint[];
  dataKey: "voltage" | "current" | "activePower";
  unit: string;
  range?: ChartRange;
}

export function PowerRealtimeChart({
  title,
  data,
  dataKey,
  unit,
  range = "1h",
}: PowerRealtimeChartProps) {
  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);

    if (range === "1h" || range === "24h") {
      return date.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      });
    }

    return date.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const option = {
    tooltip: {
      trigger: "axis",
    },

    grid: {
      left: 55,
      right: 20,
      top: 25,
      bottom: 35,
    },

    xAxis: {
      type: "category",
      boundaryGap: false,
      data: data.map((item) =>
        formatTime(item.timestamp)
      ),
    },

    yAxis: {
      type: "value",
      name: unit,
      scale: true,
    },

    series: [
      {
        name: title,
        type: "line",
        smooth: true,
        showSymbol: false,
        data: data.map((item) => item[dataKey]),
        lineStyle: {
          width: 2,
        },
        areaStyle: {
          opacity: 0.08,
        },
      },
    ],
  };

  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-4 text-base font-semibold">
        {title}
      </h3>

      <ReactECharts
        option={option}
        style={{
          height: 260,
          width: "100%",
        }}
        notMerge
      />
    </div>
  );
}