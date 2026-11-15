import type { ReactNode } from "react";

import {
  Activity,
  ArrowLeftRight,
  Gauge,
  RadioTower,
  RefreshCw,
  Zap,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  usePM2120Realtime,
} from "@/hooks/usePM2120Realtime";

// ==========================================
// CONFIGURATION
// ==========================================

const DEVICE_ID = "PM2120-001";

// ==========================================
// FORMAT NUMBER
// ==========================================

function formatValue(
  value: number | undefined,
  decimals = 2
): string {

  if (
    value === undefined ||
    value === null ||
    !Number.isFinite(value)
  ) {
    return "--";
  }

  return value.toFixed(decimals);
}

// ==========================================
// METRIC CARD
// ==========================================

function MetricCard({
  title,
  value,
  unit,
  icon,
  accent = "",
}: {
  title: string;
  value: string;
  unit: string;
  icon?: ReactNode;
  accent?: string;
}) {

  return (
    <Card className="min-w-0">

      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">

        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>

        <span className={`text-muted-foreground ${accent}`}>
          {icon}
        </span>

      </CardHeader>

      <CardContent>

        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">

          <span className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
            {value}
          </span>

          <span className="text-sm text-muted-foreground">
            {unit}
          </span>

        </div>

      </CardContent>

    </Card>
  );
}

// ==========================================
// METRIC SECTION
// ==========================================

function MetricSection({
  title,
  description,
  icon,
  children,
  columns = "sm:grid-cols-2 lg:grid-cols-3",
}: {
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
  columns?: string;
}) {

  return (
    <section className="space-y-3">

      <div className="flex items-start gap-3">

        <div className="mt-0.5 rounded-lg bg-muted p-2 text-muted-foreground">
          {icon}
        </div>

        <div>

          <h2 className="text-lg font-semibold tracking-tight">
            {title}
          </h2>

          <p className="text-sm text-muted-foreground">
            {description}
          </p>

        </div>

      </div>

      <div className={`grid gap-3 ${columns}`}>
        {children}
      </div>

    </section>
  );
}

// ==========================================
// MAIN PAGE
// ==========================================

export default function PM2120Page() {

  const {
    data,
    connected,
    isOnline,
  } = usePM2120Realtime(DEVICE_ID);

  const electrical = data?.telemetry.electrical;

  const lastUpdate = data?.telemetry.timestamp
    ? new Date(
        data.telemetry.timestamp
      ).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "medium",
      })
    : "Belum ada data";

  // ========================================
  // RENDER
  // ========================================

  return (

    <div className="space-y-7 p-4 md:p-6">

      {/* ================================== */}
      {/* PAGE HEADER */}
      {/* ================================== */}

      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">

        <div>

          <div className="mb-2 flex flex-wrap items-center gap-2">

            <Badge variant="outline">
              Power Meter
            </Badge>

            <Badge variant="secondary">
              Schneider PM2120
            </Badge>

            <Badge variant="outline">
              {DEVICE_ID}
            </Badge>

          </div>

          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            Monitoring PM2120
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Three-phase electrical parameters and energy consumption
          </p>

        </div>

        {/* CONNECTION STATUS */}

        <div className="flex flex-wrap items-center gap-2">

          <Badge
            variant="outline"
            className="gap-1.5 px-3 py-1.5"
          >

            <RadioTower className="size-3.5" />

            Backend:

            {connected ? "Connected" : "Disconnected"}

          </Badge>

          <Badge
            variant="outline"
            className="gap-1.5 px-3 py-1.5"
          >

            <span
              className={`size-2 rounded-full ${
                isOnline
                  ? "bg-green-500"
                  : "bg-muted-foreground"
              }`}
            />

            PM2120:

            {isOnline ? "Online" : "Offline"}

          </Badge>

        </div>

      </div>

      {/* ================================== */}
      {/* LIVE INFORMATION */}
      {/* ================================== */}

      <Card className="border-dashed bg-muted/20">

        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">

          <div className="flex items-start gap-3">

            <div className="rounded-lg bg-background p-2 text-muted-foreground">

              <RefreshCw className="size-4" />

            </div>

            <div>

              <p className="text-sm font-medium">

                {isOnline
                  ? "Receiving live telemetry"
                  : "Waiting for telemetry"}

              </p>

              <p className="text-xs leading-relaxed text-muted-foreground">

                {isOnline
                  ? "Data pengukuran diterima secara realtime dari backend."
                  : connected
                    ? "Backend terhubung. Menunggu data terbaru dari PM2120."
                    : "Belum terhubung dengan backend. Periksa koneksi server."}

              </p>

            </div>

          </div>

          <div className="shrink-0 text-xs text-muted-foreground">

            <p>Last update:</p>

            <p className="font-medium">
              {lastUpdate}
            </p>

          </div>

        </CardContent>

      </Card>

      {/* ================================== */}
      {/* 1. VOLTAGE */}
      {/* ================================== */}

      <MetricSection
        title="Voltage"
        description="Tegangan antar fasa dan fasa ke netral"
        icon={<Zap className="size-4" />}
      >

        <MetricCard
          title="Voltage L1 – N"
          value={formatValue(electrical?.voltage.l1n, 1)}
          unit="V"
        />

        <MetricCard
          title="Voltage L2 – N"
          value={formatValue(electrical?.voltage.l2n, 1)}
          unit="V"
        />

        <MetricCard
          title="Voltage L3 – N"
          value={formatValue(electrical?.voltage.l3n, 1)}
          unit="V"
        />

        <MetricCard
          title="Voltage L1 – L2"
          value={formatValue(electrical?.voltage.l12, 1)}
          unit="V"
        />

        <MetricCard
          title="Voltage L2 – L3"
          value={formatValue(electrical?.voltage.l23, 1)}
          unit="V"
        />

        <MetricCard
          title="Voltage L3 – L1"
          value={formatValue(electrical?.voltage.l31, 1)}
          unit="V"
        />

      </MetricSection>

      {/* ================================== */}
      {/* 2. CURRENT */}
      {/* ================================== */}

      <MetricSection
        title="Current"
        description="Arus pada masing-masing fasa dan penghantar netral"
        icon={<Activity className="size-4" />}
        columns="sm:grid-cols-2 lg:grid-cols-4"
      >

        <MetricCard
          title="Current L1"
          value={formatValue(electrical?.current.l1)}
          unit="A"
        />

        <MetricCard
          title="Current L2"
          value={formatValue(electrical?.current.l2)}
          unit="A"
        />

        <MetricCard
          title="Current L3"
          value={formatValue(electrical?.current.l3)}
          unit="A"
        />

        <MetricCard
          title="Current Neutral"
          value={formatValue(electrical?.current.neutral)}
          unit="A"
        />

      </MetricSection>

      {/* ================================== */}
      {/* 3. ACTIVE POWER */}
      {/* ================================== */}

      <MetricSection
        title="Active Power"
        description="Daya aktif per fasa dan total daya aktif sistem"
        icon={<Zap className="size-4" />}
      >

        <MetricCard
          title="Active Power L1"
          value={formatValue(electrical?.activePower.l1, 3)}
          unit="kW"
        />

        <MetricCard
          title="Active Power L2"
          value={formatValue(electrical?.activePower.l2, 3)}
          unit="kW"
        />

        <MetricCard
          title="Active Power L3"
          value={formatValue(electrical?.activePower.l3, 3)}
          unit="kW"
        />

        <MetricCard
          title="Active Power Total"
          value={formatValue(electrical?.activePower.total, 3)}
          unit="kW"
          icon={<Zap className="size-5" />}
          accent="text-primary"
        />

      </MetricSection>

      {/* ================================== */}
      {/* 4. ENERGY */}
      {/* ================================== */}

      <MetricSection
        title="Energy"
        description="Akumulasi energi aktif yang tercatat oleh power meter"
        icon={<Gauge className="size-4" />}
        columns="sm:grid-cols-2 lg:grid-cols-3"
      >

        <MetricCard
          title="Active Energy Total"
          value={formatValue(electrical?.activeEnergyTotal, 3)}
          unit="kWh"
          icon={<Gauge className="size-5" />}
          accent="text-primary"
        />

      </MetricSection>

      {/* ================================== */}
      {/* 5. TRUE POWER FACTOR */}
      {/* ================================== */}

      <MetricSection
        title="True Power Factor"
        description="True power factor pada setiap fasa dan nilai total sistem"
        icon={<ArrowLeftRight className="size-4" />}
      >

        <MetricCard
          title="True PF L1"
          value={formatValue(electrical?.truePowerFactor.l1, 3)}
          unit="PF"
        />

        <MetricCard
          title="True PF L2"
          value={formatValue(electrical?.truePowerFactor.l2, 3)}
          unit="PF"
        />

        <MetricCard
          title="True PF L3"
          value={formatValue(electrical?.truePowerFactor.l3, 3)}
          unit="PF"
        />

        <MetricCard
          title="True PF Total"
          value={formatValue(electrical?.truePowerFactor.total, 3)}
          unit="PF"
          icon={<ArrowLeftRight className="size-5" />}
          accent="text-primary"
        />

      </MetricSection>

      {/* ================================== */}
      {/* FOOTER */}
      {/* ================================== */}

      <div className="border-t pt-4 text-xs text-muted-foreground">

        Device ID: {DEVICE_ID}

        {" | "}

        Data source: MQTT / Backend / Socket.IO

        {" | "}

        {isOnline
          ? "Live monitoring active"
          : "No recent telemetry"}

      </div>

    </div>

  );
}