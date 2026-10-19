import ReactECharts from "echarts-for-react";

import type { EChartsOption } from "echarts";
import type { MotorChartData } from "@/types/motor";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Activity } from "lucide-react";

interface CurrentChartProps {
  data: MotorChartData[];
}

export function CurrentChart({ data }: CurrentChartProps) {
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
      data: ["R", "S", "T"],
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
      name: "Current (A)",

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
        name: "R",
        type: "line",
        smooth: true,
        showSymbol: false,
        data: data.map((item) => item.current.r),
        lineStyle: {
          width: 2,
          color: "#ef4444",
        },
        itemStyle: {
          color: "#ef4444",
        },
      },

      {
        name: "S",
        type: "line",
        smooth: true,
        showSymbol: false,
        data: data.map((item) => item.current.s),
        lineStyle: {
          width: 2,
          color: "#eab308",
        },
        itemStyle: {
          color: "#eab308",
        },
      },

      {
        name: "T",
        type: "line",
        smooth: true,
        showSymbol: false,
        data: data.map((item) => item.current.t),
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
          <Activity className="size-5 text-blue-400" />
          Three-Phase Current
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