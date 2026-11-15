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

import { useState } from "react";

import { usePowerHistory } from "@/hooks/usePowerHistory";

import { PowerRangeSelector } from "@/components/power/PowerRangeSelector";

import type { ChartRange } from "@/types/power";

import {
  PowerHistoryTable,
} from "@/components/power/PowerHistoryTable";

import {
  usePowerHistoryTable,
} from "@/hooks/usePowerHistoryTable";

export default function SinglePhasePage() {
  const {
  powerData,
  connected,
  isOnline,
  } = usePowerMonitoring();

  const electrical = powerData?.telemetry.electrical;

  const [chartRange, setChartRange] =
  useState<ChartRange>("1h");

  const {
    data: historyData,
    loading: historyLoading,
    error: historyError,
  } = usePowerHistory(chartRange);

  const {
    data: tableData,
    loading: tableLoading,
    error: tableError,
  } = usePowerHistoryTable();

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

      <div className="space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-4">
    <div>
      <h2 className="text-xl font-semibold">
        Electrical History
      </h2>

      <p className="text-sm text-muted-foreground">
        Historical measurements stored in MySQL
      </p>
    </div>

    <PowerRangeSelector
      value={chartRange}
      onChange={setChartRange}
    />
  </div>

  {historyLoading && (
    <p className="text-sm text-muted-foreground">
      Loading history...
    </p>
  )}

  {historyError && (
    <p className="text-sm text-destructive">
      Failed to load history: {historyError}
    </p>
  )}

  <div className="grid gap-4 xl:grid-cols-2">
      <PowerRealtimeChart
        title="Voltage"
        data={historyData}
        dataKey="voltage"
        unit="V"
        range={chartRange}
      />

      <PowerRealtimeChart
        title="Current"
        data={historyData}
        dataKey="current"
        unit="A"
        range={chartRange}
      />

      <PowerRealtimeChart
        title="Active Power"
        data={historyData}
        dataKey="activePower"
        unit="W"
        range={chartRange}
      />
    </div>

    {/* ===================================== */}
    {/* MYSQL MEASUREMENT HISTORY TABLE       */}
    {/* ===================================== */}

    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">
          Measurement History
        </h2>

        <p className="text-sm text-muted-foreground">
          Detailed electrical measurement records
          retrieved from MySQL
        </p>
      </div>

      <PowerHistoryTable
        data={tableData}
        loading={tableLoading}
        error={tableError}
      />
    </section>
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