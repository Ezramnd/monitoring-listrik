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

import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
} from "@/components/ui/table";

import {
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import {
  Database,
} from "lucide-react";

import {
  usePM2120History,
} from "@/hooks/usePM2120History";

// ==========================================
// CONFIGURATION
// ==========================================

const DEVICE_ID = "PM2120-001";

// ==========================================
// FORMAT NUMBER - NULL SAFE
// ==========================================

// ==========================================
// FORMAT DATE TIME - WIB (UTC+7)
// ==========================================

function formatDateTime(
  value: string | number | Date | null | undefined
): string {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "—";
  }

  const date = value instanceof Date
    ? value
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function formatValue(
  value: number | null | undefined,
  decimals = 2
): string {

  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return "—";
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

  const {
    rows: mysqlRows,
    total: mysqlTotal,
    totalPages: mysqlTotalPages,
    page: mysqlPage,
    loading: mysqlLoading,
    error: mysqlError,
    setPage: setMysqlPage,
    refresh: refreshMysqlHistory,
  } = usePM2120History(DEVICE_ID);

  const electrical = data?.telemetry.electrical;

  const lastUpdate = data?.telemetry.timestamp
    ? new Date(
        data.telemetry.timestamp
      ).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "medium",
        timeZone: "Asia/Jakarta",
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
{/* MYSQL HISTORY TABLE */}
{/* ================================== */}

<Card>

  <CardHeader>

    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">

      <div>
        <CardTitle className="flex items-center gap-2">
          <Database className="size-5" />
          Histori Pengukuran PM2120
        </CardTitle>

        <p className="mt-1 text-sm text-muted-foreground">
          Seluruh data pengukuran yang tersimpan di database MySQL.
        </p>
      </div>

      <button
        type="button"
        onClick={refreshMysqlHistory}
        disabled={mysqlLoading}
        className="inline-flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
      >
        <RefreshCw
          className={`size-4 ${mysqlLoading ? "animate-spin" : ""}`}
        />
        Refresh Data
      </button>

    </div>

    <div className="flex flex-wrap gap-2 pt-3">

      <Badge variant="outline">
        Total: {mysqlTotal.toLocaleString("id-ID")} records
      </Badge>

      <Badge variant="secondary">
        50 records per halaman
      </Badge>

    </div>

  </CardHeader>

  <CardContent>

    {mysqlError && (
      <div className="rounded-md border border-destructive/30 p-3 text-sm text-destructive">
        Gagal mengambil data MySQL: {mysqlError}
      </div>
    )}

    {mysqlLoading && mysqlRows.length === 0 && (
      <div className="py-10 text-center text-sm text-muted-foreground">
        Memuat data dari database MySQL...
      </div>
    )}

    {!mysqlLoading &&
      !mysqlError &&
      mysqlRows.length === 0 && (
        <div className="py-10 text-center text-sm text-muted-foreground">
          Belum ada data pengukuran di database.
        </div>
    )}

    {mysqlRows.length > 0 && (

      <Table className="min-w-[2200px]">

        <TableCaption>
          Histori pengukuran PM2120 dari database MySQL.
        </TableCaption>

        <TableHeader>

          <TableRow>

            <TableHead>Waktu Ukur</TableHead>
            <TableHead>Waktu Diterima</TableHead>

            <TableHead>V L1-N</TableHead>
            <TableHead>V L2-N</TableHead>
            <TableHead>V L3-N</TableHead>
            <TableHead>V L1-L2</TableHead>
            <TableHead>V L2-L3</TableHead>
            <TableHead>V L3-L1</TableHead>

            <TableHead>I L1</TableHead>
            <TableHead>I L2</TableHead>
            <TableHead>I L3</TableHead>
            <TableHead>I Neutral</TableHead>

            <TableHead>P L1</TableHead>
            <TableHead>P L2</TableHead>
            <TableHead>P L3</TableHead>
            <TableHead>P Total</TableHead>

            <TableHead>Energy</TableHead>

            <TableHead>PF L1</TableHead>
            <TableHead>PF L2</TableHead>
            <TableHead>PF L3</TableHead>
            <TableHead>PF Total</TableHead>

          </TableRow>

        </TableHeader>

        <TableBody>

          {mysqlRows.map((row) => {

            const e = row.electrical;

            const values = [

              formatValue(e.voltage.l1n, 1),
              formatValue(e.voltage.l2n, 1),
              formatValue(e.voltage.l3n, 1),
              formatValue(e.voltage.l12, 1),
              formatValue(e.voltage.l23, 1),
              formatValue(e.voltage.l31, 1),

              formatValue(e.current.l1),
              formatValue(e.current.l2),
              formatValue(e.current.l3),
              formatValue(e.current.neutral),

              formatValue(e.activePower.l1, 3),
              formatValue(e.activePower.l2, 3),
              formatValue(e.activePower.l3, 3),
              formatValue(e.activePower.total, 3),

              formatValue(e.activeEnergyTotal, 3),

              formatValue(e.truePowerFactor.l1, 3),
              formatValue(e.truePowerFactor.l2, 3),
              formatValue(e.truePowerFactor.l3, 3),
              formatValue(e.truePowerFactor.total, 3),

            ];

            return (

              <TableRow key={row.id}>

                <TableCell className="whitespace-nowrap">
                  {formatDateTime(row.timestamp)}
                </TableCell>

                <TableCell className="whitespace-nowrap">
                  {formatDateTime(row.receivedAt)}
                </TableCell>

                {values.map((value, index) => (

                  <TableCell
                    key={index}
                    className="text-right tabular-nums"
                  >
                    {value}
                  </TableCell>

                ))}

              </TableRow>

            );

          })}

        </TableBody>

      </Table>

    )}

    {/* PAGINATION */}

    <div className="mt-5 flex flex-col justify-between gap-3 border-t pt-4 sm:flex-row sm:items-center">

      <p className="text-sm text-muted-foreground">
        Halaman {mysqlPage} dari {mysqlTotalPages}
        {" | "}
        Total {mysqlTotal.toLocaleString("id-ID")} records
      </p>

      <div className="flex items-center gap-2">

        <button
          type="button"
          disabled={mysqlPage <= 1 || mysqlLoading}
          onClick={() => setMysqlPage((p) => p - 1)}
          className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm hover:bg-muted disabled:opacity-40"
        >
          <ChevronLeft className="size-4" />
          Sebelumnya
        </button>

        <button
          type="button"
          disabled={
            mysqlPage >= mysqlTotalPages ||
            mysqlLoading ||
            mysqlTotal === 0
          }
          onClick={() => setMysqlPage((p) => p + 1)}
          className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm hover:bg-muted disabled:opacity-40"
        >
          Berikutnya
          <ChevronRight className="size-4" />
        </button>

      </div>

    </div>

  </CardContent>

</Card>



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