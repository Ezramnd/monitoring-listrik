import ReactECharts from "echarts-for-react";

import type { EChartsOption } from "echarts";
import type { MotorChartData } from "@/types/motor";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Gauge } from "lucide-react";

interface PowerChartProps {
  data: MotorChartData[];
}

export function PowerChart({ data }: PowerChartProps) {
  const option: EChartsOption = {
    backgroundColor: "transparent",

    tooltip: {
      trigger: "axis",
      backgroundColor: "#1e293b",
      borderColor: "#334155",
      textStyle: {
        color: "#f8fafc",
      },
    },

    grid: {
      left: 15,
      right: 20,
      top: 20,
      bottom: 20,
      containLabel: true,
    },

    xAxis: {
      type: "category",
      boundaryGap: false,
      data: data.map((item) => item.timestamp),

      axisLabel: {
        color: "#94a3b8",
      },

      axisLine: {
        lineStyle: {
          color: "#334155",
        },
      },
    },

    yAxis: {
      type: "value",
      scale: true,
      name: "Power (kW)",

      nameTextStyle: {
        color: "#94a3b8",
      },

      axisLabel: {
        color: "#94a3b8",
      },

      splitLine: {
        lineStyle: {
          color: "#1e293b",
        },
      },
    },

    series: [
      {
        name: "Active Power",
        type: "line",
        smooth: true,
        showSymbol: false,
        data: data.map((item) => item.activePower),

        lineStyle: {
          width: 3,
          color: "#22c55e",
        },

        itemStyle: {
          color: "#22c55e",
        },

        areaStyle: {
          color: "rgba(34, 197, 94, 0.12)",
        },
      },
    ],

    animation: false,
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Gauge className="size-5 text-green-400" />
          Active Power
        </CardTitle>
      </CardHeader>

      <CardContent>
        <ReactECharts
          option={option}
          style={{
            height: 320,
            width: "100%",
          }}
          notMerge
          lazyUpdate
        />
      </CardContent>
    </Card>
  );
}