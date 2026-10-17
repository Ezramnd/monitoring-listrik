import {
  Activity,
  Gauge,
  Power,
  Zap,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";

const overviewCards = [
  {
    title: "Motor Status",
    value: "UNKNOWN",
    description: "No telemetry received",
    icon: Power,
  },
  {
    title: "Line Voltage",
    value: "—",
    description: "Voltage R-S, S-T, T-R",
    icon: Zap,
  },
  {
    title: "Line Current",
    value: "—",
    description: "Current R, S, T",
    icon: Gauge,
  },
  {
    title: "Active Power",
    value: "—",
    description: "Total three-phase power",
    icon: Activity,
  },
];

export default function Dashboard() {
  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Dashboard
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Real-time monitoring of three-phase Star–Delta motor
          </p>
        </div>

        <Badge variant="outline">
          MOTOR-001
        </Badge>
      </div>

      {/* Overview Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overviewCards.map((item) => (
          <Card key={item.title}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {item.title}
              </CardTitle>

              <item.icon className="size-5 text-blue-500" />
            </CardHeader>

            <CardContent>
              <div className="text-2xl font-bold">
                {item.value}
              </div>

              <p className="mt-2 text-xs text-muted-foreground">
                {item.description}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Monitoring Placeholder */}
      <Card>
        <CardHeader>
          <CardTitle>Electrical Monitoring</CardTitle>
        </CardHeader>

        <CardContent>
          <div className="flex min-h-64 items-center justify-center rounded-lg border border-dashed border-border">
            <div className="text-center">
              <Activity className="mx-auto mb-3 size-8 text-muted-foreground" />

              <p className="font-medium">
                Real-Time Monitoring
              </p>

              <p className="mt-1 text-sm text-muted-foreground">
                Electrical charts will be displayed here.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}