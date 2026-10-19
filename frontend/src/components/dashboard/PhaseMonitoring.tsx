import { Activity, Zap } from "lucide-react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import type {
  ThreePhaseVoltage,
  ThreePhaseCurrent,
} from "@/types/motor";

interface PhaseMonitoringProps {
  voltage: ThreePhaseVoltage;
  current: ThreePhaseCurrent;
}

export function PhaseMonitoring({
  voltage,
  current,
}: PhaseMonitoringProps) {
  const voltageData = [
    {
      phase: "R-S",
      value: voltage.rs,
      color: "bg-red-500",
    },
    {
      phase: "S-T",
      value: voltage.st,
      color: "bg-yellow-500",
    },
    {
      phase: "T-R",
      value: voltage.tr,
      color: "bg-blue-500",
    },
  ];

  const currentData = [
    {
      phase: "R",
      value: current.r,
      color: "bg-red-500",
    },
    {
      phase: "S",
      value: current.s,
      color: "bg-yellow-500",
    },
    {
      phase: "T",
      value: current.t,
      color: "bg-blue-500",
    },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2">

      {/* Voltage Monitoring */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="size-5 text-blue-400" />
            Three-Phase Voltage
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-5">
          {voltageData.map((item) => (
            <div
              key={item.phase}
              className="flex items-center justify-between rounded-lg border border-border bg-muted/30 p-4"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`size-3 rounded-full ${item.color}`}
                />

                <span className="font-medium">
                  Phase {item.phase}
                </span>
              </div>

              <span className="font-mono text-lg font-semibold">
                {item.value.toFixed(1)} V
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Current Monitoring */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="size-5 text-blue-400" />
            Three-Phase Current
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-5">
          {currentData.map((item) => (
            <div
              key={item.phase}
              className="flex items-center justify-between rounded-lg border border-border bg-muted/30 p-4"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`size-3 rounded-full ${item.color}`}
                />

                <span className="font-medium">
                  Phase {item.phase}
                </span>
              </div>

              <span className="font-mono text-lg font-semibold">
                {item.value.toFixed(2)} A
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

    </div>
  );
}