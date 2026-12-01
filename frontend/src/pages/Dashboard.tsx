import {
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import {
  Activity,
  BatteryCharging,
  Gauge,
  RadioTower,
  RefreshCw,
  Wifi,
  WifiOff,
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
  type PM2120NullableNumber,
} from "@/hooks/usePM2120Realtime";

import { socket } from "@/lib/socket";
import { PM2120HistoricalTrend } from "@/components/dashboard/PM2120HistoricalTrend";

const DEVICE_ID = "PM2120-001";
const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

const PLN_TARIFF_RAW = import.meta.env.VITE_PLN_TARIFF_PER_KWH;
const PLN_TARIFF_FALLBACK = Number(PLN_TARIFF_RAW);
const HAS_VALID_TARIFF_FALLBACK =
  PLN_TARIFF_RAW !== undefined &&
  PLN_TARIFF_RAW.trim() !== "" &&
  Number.isFinite(PLN_TARIFF_FALLBACK) &&
  PLN_TARIFF_FALLBACK >= 0;

interface PM2120DashboardSettings {
  deviceId: string;
  voltageMin: number;
  voltageMax: number;
  voltageLLMin: number;
  voltageLLMax: number;
  currentMin: number;
  currentMax: number;
  energyTariffPerKwh: number | null;
  truePowerFactorMin: number;
}

interface PM2120DashboardPowerStats {
  deviceId: string;
  averagePower24h: number | null;
  peakPowerToday: number | null;
  generatedAt: string;
}

interface GaugeCardProps {
  title: string;
  value: number | null;
  unit: string;
  min: number;
  max: number;
  icon: ReactNode;
  digits?: number;
  footer: string;
  status: string;
  statusTone?: "normal" | "warning" | "danger" | "muted";
}

const DEFAULT_SETTINGS: PM2120DashboardSettings = {
  deviceId: DEVICE_ID,
  voltageMin: 200,
  voltageMax: 240,
  voltageLLMin: 346.41,
  voltageLLMax: 415.69,
  currentMin: 0,
  currentMax: 20,
  energyTariffPerKwh: HAS_VALID_TARIFF_FALLBACK
    ? PLN_TARIFF_FALLBACK
    : 0,
  truePowerFactorMin: 0.5,
};

function averageOfThree(
  a: PM2120NullableNumber | undefined,
  b: PM2120NullableNumber | undefined,
  c: PM2120NullableNumber | undefined,
): number | null {
  const values = [a, b, c];

  if (
    values.some(
      (value) =>
        typeof value !== "number" || !Number.isFinite(value),
    )
  ) {
    return null;
  }

  return (
    (values[0] as number) +
    (values[1] as number) +
    (values[2] as number)
  ) / 3;
}

function formatNumber(
  value: number | null | undefined,
  digits = 2,
): string {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return "—";
  }

  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatRupiah(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatTariff(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatTimestamp(value: string | undefined): string {
  if (!value) return "Belum ada data";

  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Belum ada data";

  return date.toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Jakarta",
  });
}

function getRangeStatus(
  value: number | null,
  min: number,
  max: number,
): { label: string; tone: GaugeCardProps["statusTone"] } {
  if (value === null) {
    return { label: "Tidak tersedia", tone: "muted" };
  }

  if (value < min) {
    return { label: "Di bawah batas", tone: "warning" };
  }

  if (value > max) {
    return { label: "Di atas batas", tone: "danger" };
  }

  return { label: "Normal", tone: "normal" };
}

function statusClass(tone: GaugeCardProps["statusTone"]): string {
  switch (tone) {
    case "warning":
      return "border-amber-500/30 bg-amber-500/10 text-amber-400";
    case "danger":
      return "border-red-500/30 bg-red-500/10 text-red-400";
    case "muted":
      return "border-slate-500/30 bg-slate-500/10 text-slate-400";
    default:
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-400";
  }
}

function GaugeCard({
  title,
  value,
  unit,
  min,
  max,
  icon,
  digits = 2,
  footer,
  status,
  statusTone = "normal",
}: GaugeCardProps) {
  const validRange =
    Number.isFinite(min) &&
    Number.isFinite(max) &&
    max > min;

  const ratio =
    validRange && value !== null && Number.isFinite(value)
      ? Math.min(1, Math.max(0, (value - min) / (max - min)))
      : 0;

  const arcLength = 251.33;

  return (
    <Card className="h-full border-slate-700/70 bg-[#0b1b31] text-slate-100 shadow-lg shadow-black/10">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base font-semibold text-slate-200">
          {title}
        </CardTitle>
        <div className="flex size-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
          {icon}
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col">
        <div className="relative mx-auto w-full max-w-[300px]">
          <svg
            viewBox="0 0 200 138"
            className="block h-auto w-full overflow-visible"
            role="img"
            aria-label={`${title}: ${formatNumber(value, digits)} ${unit}`}
          >
            <path
              d="M 20 100 A 80 80 0 0 1 180 100"
              fill="none"
              stroke="#26384d"
              strokeWidth="16"
              strokeLinecap="round"
            />
            <path
              d="M 20 100 A 80 80 0 0 1 180 100"
              fill="none"
              stroke="#089bb8"
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={`${arcLength * ratio} ${arcLength}`}
            />
            <text
              x="100"
              y="82"
              textAnchor="middle"
              className="fill-slate-50"
              style={{ fontSize: 25, fontWeight: 700 }}
            >
              {formatNumber(value, digits)}
            </text>
            <text
              x="100"
              y="104"
              textAnchor="middle"
              className="fill-slate-400"
              style={{ fontSize: 13, fontWeight: 600 }}
            >
              {unit}
            </text>
            <text
              x="20"
              y="132"
              textAnchor="start"
              className="fill-slate-400"
              style={{ fontSize: 11, fontWeight: 600 }}
            >
              {formatNumber(min, digits)} {unit}
            </text>
            <text
              x="180"
              y="132"
              textAnchor="end"
              className="fill-slate-400"
              style={{ fontSize: 11, fontWeight: 600 }}
            >
              {formatNumber(max, digits)} {unit}
            </text>
          </svg>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-700/70 pt-4 text-sm">
          <span className="min-w-0 truncate text-slate-400">{footer}</span>
          <Badge
            variant="outline"
            className={`shrink-0 ${statusClass(statusTone)}`}
          >
            {status}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}

function SummaryMetricCard({
  title,
  icon,
  value,
  unit,
  description,
  secondary,
}: {
  title: string;
  icon: ReactNode;
  value: string;
  unit?: string;
  description: string;
  secondary?: ReactNode;
}) {
  return (
    <Card className="h-full border-slate-700/70 bg-[#0b1b31] text-slate-100 shadow-lg shadow-black/10">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base font-semibold text-slate-200">
          {title}
        </CardTitle>
        <div className="flex size-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
          {icon}
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
            {value}
          </span>
          {unit && (
            <span className="text-base font-semibold text-cyan-400">
              {unit}
            </span>
          )}
        </div>

        {secondary && (
          <div className="mt-5 grid grid-cols-2 gap-3">
            {secondary}
          </div>
        )}

        <div className="mt-auto border-t border-slate-700/70 pt-4 text-sm text-slate-400">
          {description}
        </div>
      </CardContent>
    </Card>
  );
}

function StatItem({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 truncate text-lg font-semibold text-slate-200">
        {value}
      </p>
    </div>
  );
}

export default function Dashboard() {
  const {
    data,
    connected,
    isOnline,
    lastReceivedAt,
  } = usePM2120Realtime(DEVICE_ID);

  const electrical = data?.telemetry.electrical;

  const [settings, setSettings] =
    useState<PM2120DashboardSettings>(DEFAULT_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [powerStats, setPowerStats] =
    useState<PM2120DashboardPowerStats | null>(null);
  const [powerStatsLoading, setPowerStatsLoading] = useState(true);
  const [powerStatsError, setPowerStatsError] = useState<string | null>(null);

  
  const currentAverage = averageOfThree(
    electrical?.current.l1,
    electrical?.current.l2,
    electrical?.current.l3,
  );

  const voltageLNAverage = averageOfThree(
    electrical?.voltage.l1n,
    electrical?.voltage.l2n,
    electrical?.voltage.l3n,
  );

  const voltageLLAverage = averageOfThree(
    electrical?.voltage.l12,
    electrical?.voltage.l23,
    electrical?.voltage.l31,
  );


  const tariff = settings.energyTariffPerKwh;
  const activeEnergy = electrical?.activeEnergyTotal ?? null;
  const estimatedEnergyCost =
    typeof activeEnergy === "number" &&
    Number.isFinite(activeEnergy) &&
    activeEnergy >= 0 &&
    typeof tariff === "number" &&
    Number.isFinite(tariff) &&
    tariff >= 0
      ? activeEnergy * tariff
      : null;

  const voltageLLMin = settings.voltageLLMin;
  const voltageLLMax = settings.voltageLLMax;

  const currentStatus = getRangeStatus(
    currentAverage,
    settings.currentMin,
    settings.currentMax,
  );

  const voltageLNStatus = getRangeStatus(
    voltageLNAverage,
    settings.voltageMin,
    settings.voltageMax,
  );

  const voltageLLStatus = getRangeStatus(
    voltageLLAverage,
    voltageLLMin,
    voltageLLMax,
  );

  
  const fetchSettings = useCallback(
    async (signal?: AbortSignal): Promise<PM2120DashboardSettings> => {
      const response = await fetch(
        `${API_URL}/api/pm2120/${encodeURIComponent(DEVICE_ID)}/alert-settings`,
        {
          cache: "no-store",
          signal,
        },
      );

      if (!response.ok) {
        throw new Error(
          `Gagal mengambil pengaturan PM2120 (HTTP ${response.status}).`,
        );
      }

      const result =
        (await response.json()) as PM2120DashboardSettings;

      return {
        ...result,
        energyTariffPerKwh:
          result.energyTariffPerKwh ??
          (HAS_VALID_TARIFF_FALLBACK ? PLN_TARIFF_FALLBACK : 0),
      };
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();

    fetchSettings(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;

        setSettings(result);
        setSettingsError(null);
      })
      .catch((error: unknown) => {
        if (
          controller.signal.aborted ||
          (error instanceof Error && error.name === "AbortError")
        ) {
          return;
        }

        setSettingsError(
          error instanceof Error
            ? error.message
            : "Pengaturan PM2120 tidak dapat dimuat.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSettingsLoading(false);
        }
      });

    return () => controller.abort();
  }, [fetchSettings]);


  
  const fetchPowerStats = useCallback(
    async (): Promise<PM2120DashboardPowerStats> => {
      const response = await fetch(
        `${API_URL}/api/pm2120/${encodeURIComponent(DEVICE_ID)}/dashboard-stats`,
        { cache: "no-store" },
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return (await response.json()) as PM2120DashboardPowerStats;
    },
    [],
  );

  useEffect(() => {
    let active = true;

    const refreshPowerStats = () => {
      void fetchPowerStats()
        .then((result) => {
          setPowerStats(result);
          setPowerStatsError(null);
        })
        .catch((error: unknown) => {
          if (!active) return;

          setPowerStatsError(
            error instanceof Error
              ? error.message
              : "Gagal mengambil statistik daya.",
          );
        })
        .finally(() => {
          if (active) {
            setPowerStatsLoading(false);
          }
        });
    };

    const handleHistoryChanged = (event: { deviceId: string }) => {
      if (active && event.deviceId === DEVICE_ID) {
        refreshPowerStats();
      }
    };

    socket.on("pm2120:history:changed", handleHistoryChanged);

    // Pengambilan data pertama ketika Dashboard dibuka.
    refreshPowerStats();

    // Fallback refresh setiap 60 detik.
    // Refresh utama tetap dipicu oleh event setelah MySQL menyimpan data.
    const timer = window.setInterval(() => {
      if (active) {
        refreshPowerStats();
      }
    }, 60_000);

    return () => {
      active = false;
      window.clearInterval(timer);
      socket.off("pm2120:history:changed", handleHistoryChanged);
    };
  }, [fetchPowerStats]);


  const activePower = electrical?.activePower.total ?? null;
  const frequency = electrical?.frequency ?? null;
  const powerfactor = electrical?.truePowerFactor.total ?? null;

  const lastUpdate = data?.telemetry.timestamp
    ? formatTimestamp(data.telemetry.timestamp)
    : lastReceivedAt
      ? formatTimestamp(new Date(lastReceivedAt).toISOString())
      : "Belum ada data";

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge variant="outline">Power Meter</Badge>
            <Badge variant="secondary">Schneider PM2120</Badge>
            <Badge variant="secondary">AC Central IGD</Badge>
            <Badge variant="outline">{DEVICE_ID}</Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Dashboard Monitoring Listrik
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ringkasan pengukuran listrik tiga fasa secara realtime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className={
              connected
                ? "border-emerald-500/30 text-emerald-400"
                : "border-red-500/30 text-red-400"
            }
          >
            {connected ? (
              <Wifi className="mr-1 size-3.5"/>
            ) : (
              <WifiOff className="mr-1 size-3.5"/>
            )}
            Backend {connected ? "Connected" : "Disconnected"}
          </Badge>
          <Badge
            variant="outline"
            className={
              isOnline
                ? "border-emerald-500/30 text-emerald-400"
                : "border-red-500/30 text-red-400"
            }
          >
            <span
              className={`mr-1.5 size-2 rounded-full ${
                isOnline ? "bg-emerald-500" : "bg-red-500"
              }`}
            />
            PM2120 {isOnline ? "Online" : "Offline"}
          </Badge>
        </div>
      </div>

      <Card className="border-slate-700/70 bg-[#0b1b31] text-slate-100">
        <CardContent className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
              {isOnline ? (
                <Activity className="size-5"/>
              ) : (
                <WifiOff className="size-5"/>
              )}
            </div>
            <div>
              <p className="font-semibold">
                {isOnline ? "Menerima telemetry realtime" : "Menunggu telemetry PM2120"}
              </p>
              <p className="text-sm text-slate-400">
                {isOnline
                  ? "Data pengukuran diperbarui melalui MQTT setiap kali sampel diterima."
                  : "Periksa daya ESP32, koneksi WiFi, MQTT, dan komunikasi RS485."}
              </p>
            </div>
          </div>
          <div className="text-sm sm:text-right">
            <p className="text-slate-400">Pembaruan terakhir</p>
            <p className="font-medium text-slate-200">{lastUpdate}</p>
          </div>
        </CardContent>
      </Card>

      {settingsError && (
        <div
          role="alert"
          className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300"
        >
          Pengaturan PM2120 gagal dimuat. Dashboard menggunakan nilai default sementara.
          <span className="ml-1 text-amber-200">{settingsError}</span>
        </div>
      )}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <GaugeCard
          title="Current Average"
          value={currentAverage}
          unit="A"
          min={settings.currentMin}
          max={settings.currentMax}
          icon={<Activity className="size-5"/>}
          footer={`Rentang arus ${formatNumber(settings.currentMin, 2)}–${formatNumber(settings.currentMax, 2)} A`}
          status={currentStatus.label}
          statusTone={currentStatus.tone}
        />

        <GaugeCard
          title="Voltage L-L Average"
          value={voltageLLAverage}
          unit="V"
          min={voltageLLMin}
          max={voltageLLMax}
          icon={<Zap className="size-5"/>}
          footer="Mengikuti batas Voltage L-L pada PM2120 Page"
          status={voltageLLStatus.label}
          statusTone={voltageLLStatus.tone}
        />

        <GaugeCard
          title="Voltage L-N Average"
          value={voltageLNAverage}
          unit="V"
          min={settings.voltageMin}
          max={settings.voltageMax}
          icon={<Gauge className="size-5"/>}
          footer="Mengikuti batas voltage pada PM2120 Page"
          status={voltageLNStatus.label}
          statusTone={voltageLNStatus.tone}
        />
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">

        <SummaryMetricCard
          title="Frequency"
          icon={<RadioTower className="size-5"/>}
          value={formatNumber(frequency, 2)}
          unit="Hz"
          description="Frekuensi jaringan listrik dari PM2120 melalui MQTT."
          secondary={
            <div className="col-span-2">
              <StatItem
                label="Standar nominal jaringan"
                value="50,00 Hz"
              />
            </div>
          }
        />

        <SummaryMetricCard
          title="Power Factor"
          icon={<RadioTower className="size-5"/>}
          value={formatNumber(powerfactor, 2)}
          unit="cos φ"
          description="Power Factor Total listrik dari PM2120 melalui MQTT."
        />

        <SummaryMetricCard
          title="Active Power Total"
          icon={<Zap className="size-5"/>}
          value={formatNumber(activePower, 1)}
          unit="W"
          description="Daya aktif total dari pembacaan realtime PM2120."
          secondary={
            <>
              <StatItem
                label="Rata-rata 24 jam"
                value={
                  powerStatsLoading
                    ? "Memuat..."
                    : `${formatNumber(powerStats?.averagePower24h ?? null, 1)} W`
                }
              />
              <StatItem
                label="Puncak hari ini"
                value={
                  powerStatsLoading
                    ? "Memuat..."
                    : `${formatNumber(powerStats?.peakPowerToday ?? null, 1)} W`
                }
              />
            </>
          }
        />
        
        <SummaryMetricCard
          title="Active Energy Total"
          icon={<BatteryCharging className="size-5"/>}
          value={formatNumber(activeEnergy, 2)}
          unit="kWh"
          description={
            tariff !== null && Number.isFinite(tariff)
              ? `Tarif PLN ${formatTariff(tariff)}/kWh`
              : "Tarif PLN belum diatur pada PM2120 Page."
          }
          secondary={
            <div className="col-span-2">
              <StatItem
                label="Estimasi biaya energi"
                value={formatRupiah(estimatedEnergyCost)}
              />
            </div>
          }
        />
      </section>

      <PM2120HistoricalTrend deviceId={DEVICE_ID} />

      <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <span>
          {settingsLoading
            ? "Memuat pengaturan dari PM2120 Page..."
            : "Batas gauge dan tarif PLN mengikuti pengaturan pada PM2120 Page."}
        </span>
        <span className="inline-flex items-center gap-1">
          <RefreshCw className="size-3"/>
          Data realtime mengikuti interval telemetry ESP32 (±1 detik).
        </span>
      </div>

      {powerStatsError && (
        <p className="text-xs text-amber-500">
          Statistik Active Power dari MySQL belum tersedia: {powerStatsError}
        </p>
      )}
    </div>
  );
}
