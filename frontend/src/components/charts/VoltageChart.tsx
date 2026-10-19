import ReactECharts from "echarts-for-react";

import type { EChartsOption } from "echarts";
import type { MotorChartData } from "@/types/motor";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Zap } from "lucide-react";

interface VoltageChartProps {
  data: MotorChartData[];
}

export function VoltageChart({ data }: VoltageChartProps) {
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

    legend: {
      data: ["R-S", "S-T", "T-R"],
      top: 0,
      textStyle: {
        color: "#94a3b8",
      },
    },

    grid: {
      left: 15,
      right: 20,
      top: 45,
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
      name: "Voltage (V)",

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
        name: "R-S",
        type: "line",
        smooth: true,
        showSymbol: false,
        data: data.map((item) => item.voltage.rs),
        lineStyle: {
          width: 2,
          color: "#ef4444",
        },
        itemStyle: {
          color: "#ef4444",
        },
      },

      {
        name: "S-T",
        type: "line",
        smooth: true,
        showSymbol: false,
        data: data.map((item) => item.voltage.st),
        lineStyle: {
          width: 2,
          color: "#eab308",
        },
        itemStyle: {
          color: "#eab308",
        },
      },

      {
        name: "T-R",
        type: "line",
        smooth: true,
        showSymbol: false,
        data: data.map((item) => item.voltage.tr),
        lineStyle: {
          width: 2,
          color: "#3b82f6",
        },
        itemStyle: {
          color: "#3b82f6",
        },
      },
    ],

    animation: false,
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Zap className="size-5 text-blue-400" />
          Three-Phase Voltage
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