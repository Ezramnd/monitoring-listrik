import {
  Activity,
  Gauge,
  Zap,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import type { ElectricalMeasurements } from "@/types/motor";

interface ElectricalOverviewProps {
  data: ElectricalMeasurements;
}

export function ElectricalOverview({
  data,
}: ElectricalOverviewProps) {
  const metrics = [
    {
      title: "Active Power",
      value: `${data.activePower.toFixed(2)} kW`,
      description: "Total Active Power",
      icon: Zap,
    },
    {
      title: "Power Factor",
      value: data.powerFactor.toFixed(2),
      description: "Three-Phase Power Factor",
      icon: Gauge,
    },
    {
      title: "Frequency",
      value: `${data.frequency.toFixed(2)} Hz`,
      description: "Electrical Frequency",
      icon: Activity,
    },
  ];

  return (
    <>
      {metrics.map((metric) => (
        <Card key={metric.title}>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-sm">
              {metric.title}

              <metric.icon className="size-5 text-blue-400" />
            </CardTitle>
          </CardHeader>

          <CardContent>
            <div className="text-2xl font-bold">
              {metric.value}
            </div>

            <p className="mt-2 text-xs text-muted-foreground">
              {metric.description}
            </p>
          </CardContent>
        </Card>
      ))}
    </>
  );
}