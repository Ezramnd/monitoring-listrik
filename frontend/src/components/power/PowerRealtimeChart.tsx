import ReactECharts from "echarts-for-react";

import type {
  PowerChartPoint,
} from "../../types/power";

interface PowerRealtimeChartProps {
  title: string;
  data: PowerChartPoint[];
  dataKey: "voltage" | "current" | "activePower";
  unit: string;
}

export function PowerRealtimeChart({
  title,
  data,
  dataKey,
  unit,
}: PowerRealtimeChartProps) {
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
        new Date(item.timestamp).toLocaleTimeString("id-ID")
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
        areaStyle: {
          opacity: 0.08,
        },
        lineStyle: {
          width: 2,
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