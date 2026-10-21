import {
  Activity,
  Gauge,
  PlugZap,
  Radio,
  Waves,
  Zap,
} from "lucide-react";

import { Badge } from "../components/ui/badge";

import {
  PowerMetricCard,
} from "../components/power/PowerMetricCard";

import {
  PowerRealtimeChart,
} from "../components/power/PowerRealtimeChart";

import {
  usePowerMonitoring,
} from "../hooks/usePowerMonitoring";

export default function SinglePhasePage() {
  const {
    powerData,
    chartData,
    connected,
    isOnline,
  } = usePowerMonitoring();

  const electrical = powerData?.telemetry.electrical;

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Monitoring 1 Phase
          </h1>

          <p className="text-sm text-muted-foreground">
            Real-time electrical monitoring using PZEM-004T V4.0
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={connected ? "secondary" : "destructive"}>
            Backend: {connected ? "CONNECTED" : "DISCONNECTED"}
          </Badge>

          <Badge variant={isOnline ? "secondary" : "destructive"}>
            Device: {isOnline ? "ONLINE" : "OFFLINE"}
          </Badge>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <PowerMetricCard
          title="Voltage"
          value={electrical?.voltage ?? null}
          unit="V"
          decimals={1}
          icon={<Zap size={20} />}
        />

        <PowerMetricCard
          title="Current"
          value={electrical?.current ?? null}
          unit="A"
          decimals={3}
          icon={<Activity size={20} />}
        />

        <PowerMetricCard
          title="Active Power"
          value={electrical?.activePower ?? null}
          unit="W"
          decimals={1}
          icon={<PlugZap size={20} />}
        />

        <PowerMetricCard
          title="Energy"
          value={electrical?.energy ?? null}
          unit="kWh"
          decimals={3}
          icon={<Gauge size={20} />}
        />

        <PowerMetricCard
          title="Frequency"
          value={electrical?.frequency ?? null}
          unit="Hz"
          decimals={1}
          icon={<Waves size={20} />}
        />

        <PowerMetricCard
          title="Power Factor"
          value={electrical?.powerFactor ?? null}
          unit=""
          decimals={2}
          icon={<Radio size={20} />}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <PowerRealtimeChart
          title="Voltage"
          data={chartData}
          dataKey="voltage"
          unit="V"
        />

        <PowerRealtimeChart
          title="Current"
          data={chartData}
          dataKey="current"
          unit="A"
        />

        <PowerRealtimeChart
          title="Active Power"
          data={chartData}
          dataKey="activePower"
          unit="W"
        />
      </div>

      <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
        <p>
          Device ID: {powerData?.telemetry.deviceId ?? "PZEM-001"}
        </p>

        <p>
          Phase: {powerData?.telemetry.phase ?? "R"}
        </p>

        <p>
          Last measurement:{" "}
          {powerData
            ? new Date(
                powerData.telemetry.timestamp
              ).toLocaleString("id-ID")
            : "Waiting for telemetry"}
        </p>
      </div>
    </div>
  );
}