import { useEffect, useMemo, useState, } from "react";
import ReactECharts from "echarts-for-react";
import { Activity, CalendarClock, RefreshCw } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

type TrendRange = "1h" | "6h" | "24h" | "7d" | "30d" | "custom";
type TrendParameterKey =
  | "current.avg"
  | "current.l1"
  | "current.l2"
  | "current.l3"
  | "current.neutral"
  | "voltage.ln.avg"
  | "voltage.ll.avg"
  | "voltage.l1n"
  | "voltage.l2n"
  | "voltage.l3n"
  | "voltage.l12"
  | "voltage.l23"
  | "voltage.l31"
  | "activePower.total"
  | "activePower.l1"
  | "activePower.l2"
  | "activePower.l3"
  | "activeEnergyTotal"
  | "frequency"
  | "truePowerFactor.total"
  | "truePowerFactor.l1"
  | "truePowerFactor.l2"
  | "truePowerFactor.l3";

interface TrendParameter {
  key: TrendParameterKey;
  label: string;
  unit: string;
}

interface TrendPoint {
  timestamp: string;
  timestamp2?: string | null;
  value1: number | null;
  value2: number | null;
  sampleCount: number;
}

interface TrendResponse {
  deviceId: string;
  range: TrendRange;
  from: string;
  to: string;
  compareFrom?: string;
  compareTo?: string;
  bucketSeconds: number;
  count: number;
  parameters: {
    first: TrendParameter;
    second: TrendParameter;
  };
  data: TrendPoint[];
}

interface TrendRequest {
  range: TrendRange;
  parameter1: TrendParameterKey;
  parameter2: TrendParameterKey;
  from: string;
  to: string;
  compareFrom?: string;
  compareTo?: string;
  nonce: number;
}

const PARAMETER_GROUPS: {
  label: string;
  options: TrendParameter[];
}[] = [
  {
    label: "Nilai rata-rata",
    options: [
      { key: "current.avg", label: "Current Average", unit: "A" },
      { key: "voltage.ln.avg", label: "Voltage L-N Average", unit: "V" },
      { key: "voltage.ll.avg", label: "Voltage L-L Average", unit: "V" },
    ],
  },
  {
    label: "Voltage",
    options: [
      { key: "voltage.l1n", label: "Voltage L1-N", unit: "V" },
      { key: "voltage.l2n", label: "Voltage L2-N", unit: "V" },
      { key: "voltage.l3n", label: "Voltage L3-N", unit: "V" },
      { key: "voltage.l12", label: "Voltage L1-L2", unit: "V" },
      { key: "voltage.l23", label: "Voltage L2-L3", unit: "V" },
      { key: "voltage.l31", label: "Voltage L3-L1", unit: "V" },
    ],
  },
  {
    label: "Current",
    options: [
      { key: "current.l1", label: "Current L1", unit: "A" },
      { key: "current.l2", label: "Current L2", unit: "A" },
      { key: "current.l3", label: "Current L3", unit: "A" },
      { key: "current.neutral", label: "Current Neutral", unit: "A" },
    ],
  },
  {
    label: "Active Power",
    options: [
      { key: "activePower.total", label: "Active Power Total", unit: "W" },
      { key: "activePower.l1", label: "Active Power L1", unit: "W" },
      { key: "activePower.l2", label: "Active Power L2", unit: "W" },
      { key: "activePower.l3", label: "Active Power L3", unit: "W" },
    ],
  },
  {
    label: "Energy, Frequency, dan Power Factor",
    options: [
      { key: "activeEnergyTotal", label: "Active Energy Total", unit: "kWh" },
      { key: "frequency", label: "Frequency", unit: "Hz" },
      { key: "truePowerFactor.total", label: "True Power Factor Total", unit: "PF" },
      { key: "truePowerFactor.l1", label: "True Power Factor L1", unit: "PF" },
      { key: "truePowerFactor.l2", label: "True Power Factor L2", unit: "PF" },
      { key: "truePowerFactor.l3", label: "True Power Factor L3", unit: "PF" },
    ],
  },
];


const RANGE_OPTIONS: { label: string; value: TrendRange }[] = [
  { label: "1 jam", value: "1h" },
  { label: "6 jam", value: "6h" },
  { label: "24 jam", value: "24h" },
  { label: "7 hari", value: "7d" },
  { label: "30 hari", value: "30d" },
];

function formatLocalDateTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return [
    date.getFullYear(),
    "-",
    pad(date.getMonth() + 1),
    "-",
    pad(date.getDate()),
    "T",
    pad(date.getHours()),
    ":",
    pad(date.getMinutes()),
    ":",
    pad(date.getSeconds()),
  ].join("");
}

function toDatetimeLocalValue(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  const hours = `${date.getHours()}`.padStart(2, "0");
  const minutes = `${date.getMinutes()}`.padStart(2, "0");
  const seconds = `${date.getSeconds()}`.padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
}

function createPreviousPeriodRange(fromValue: string, toValue: string) {
  const fromDate = new Date(fromValue);
  const toDate = new Date(toValue);

  if (
    !Number.isFinite(fromDate.getTime()) ||
    !Number.isFinite(toDate.getTime())
  ) {
    return {
      compareFrom: "",
      compareTo: "",
    };
  }

  const durationMs = toDate.getTime() - fromDate.getTime();

  return {
    compareFrom: toDatetimeLocalValue(
      new Date(fromDate.getTime() - durationMs),
    ),
    compareTo: toDatetimeLocalValue(
      new Date(toDate.getTime() - durationMs),
    ),
  };
}

function createInitialDateRange() {
  const now = new Date();
  return {
    from: formatLocalDateTime(new Date(now.getTime() - 24 * 60 * 60 * 1000)),
    to: formatLocalDateTime(now),
  };
}


function formatAxisTime(
  timestamp: string,
  isLongRange: boolean,
  isTimeComparison = false,
): string {
  const date = new Date(timestamp);

  if (!Number.isFinite(date.getTime())) {
    return timestamp;
  }

  return date.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",

    ...(isLongRange || isTimeComparison
      ? {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }
      : {}),

    hour: "2-digit",
    minute: "2-digit",

    ...(isTimeComparison
      ? { second: "2-digit" }
      : {}),
  });
}


interface PM2120HistoricalTrendProps {
  deviceId: string;
}

export function PM2120HistoricalTrend({
  deviceId,
}: PM2120HistoricalTrendProps) {
  const initialDates = useMemo(
    () => createInitialDateRange(),
    [],
  );
  const initialCompareDates = useMemo(
    () => createPreviousPeriodRange(initialDates.from, initialDates.to),
    [initialDates],
  );
  const [selectedRange, setSelectedRange] = useState<TrendRange>("24h");
  const [fromInput, setFromInput] = useState(initialDates.from);
  const [toInput, setToInput] = useState(initialDates.to);
  const [compareFromInput, setCompareFromInput] = useState(
    initialCompareDates.compareFrom,
  );
  const [compareToInput, setCompareToInput] = useState(
    initialCompareDates.compareTo,
  );
  const [parameter1, setParameter1] =
    useState<TrendParameterKey>("voltage.ln.avg");
  const [parameter2, setParameter2] =
    useState<TrendParameterKey>("activePower.total");

  const [request, setRequest] = useState<TrendRequest>({
    range: "24h",
    parameter1: "voltage.ln.avg",
    parameter2: "activePower.total",
    from: initialDates.from,
    to: initialDates.to,
    nonce: 0,
  });

  const [result, setResult] = useState<TrendResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      range: request.range,
      parameter1: request.parameter1,
      parameter2: request.parameter2,
    });

    if (request.from) {
      params.set("from", request.from);
    }

    if (request.to) {
      params.set("to", request.to);
    }

    if (
      request.range === "custom" &&
      request.parameter1 === request.parameter2 &&
      request.compareFrom &&
      request.compareTo
    ) {
      params.set("compareFrom", request.compareFrom);
      params.set("compareTo", request.compareTo);
    }

    if (request.range === "custom") {
      params.set("from", request.from);
      params.set("to", request.to);
    }

    async function fetchTrend() {
      try {
        const response = await fetch(
          `${API_URL}/api/pm2120/${encodeURIComponent(deviceId)}/trend?${params.toString()}`,
          {
            cache: "no-store",
            signal: controller.signal,
          },
        );

        const payload = await response.json() as TrendResponse | { message?: string };

        if (!response.ok) {
          throw new Error(
            "message" in payload && payload.message
              ? payload.message
              : `Gagal mengambil data grafik (HTTP ${response.status}).`,
          );
        }

        if (!controller.signal.aborted) {
          setResult(payload as TrendResponse);
          setError(null);
        }
      } catch (fetchError) {
        if (
          fetchError instanceof Error &&
          fetchError.name === "AbortError"
        ) {
          return;
        }

        if (!controller.signal.aborted) {
          setError(
            fetchError instanceof Error
              ? fetchError.message
              : "Gagal mengambil data histori PM2120.",
          );
          setResult(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void fetchTrend();

    return () => controller.abort();
  }, [deviceId, request]);

  
const updateMainFromInput = (value: string) => {
    setFromInput(value);
    const previous = createPreviousPeriodRange(value, toInput);
    setCompareFromInput(previous.compareFrom);
    setCompareToInput(previous.compareTo);
  };

  const updateMainToInput = (value: string) => {
    setToInput(value);
    const previous = createPreviousPeriodRange(fromInput, value);
    setCompareFromInput(previous.compareFrom);
    setCompareToInput(previous.compareTo);
  };

  const applyRequest = (range: TrendRange) => {
    let nextCompareFrom: string | undefined;
    let nextCompareTo: string | undefined;

    if (range === "custom") {
      if (!fromInput || !toInput || fromInput >= toInput) {
        setError("Periode utama tidak valid. Waktu mulai harus lebih awal.");
        return;
      }

      if (parameter1 === parameter2) {
        if (!compareFromInput || !compareToInput) {
          setError("Periode pembanding harus diisi.");
          return;
        }

        if (compareFromInput >= compareToInput) {
          setError(
            "Periode pembanding tidak valid. Waktu mulai harus lebih awal.",
          );
          return;
        }

        const mainDuration =
          new Date(toInput).getTime() - new Date(fromInput).getTime();
        const compareDuration =
          new Date(compareToInput).getTime() -
          new Date(compareFromInput).getTime();

        if (
          !Number.isFinite(mainDuration) ||
          !Number.isFinite(compareDuration) ||
          mainDuration !== compareDuration
        ) {
          setError(
            "Durasi Periode 1 dan Periode 2 harus sama agar grafik dapat dibandingkan.",
          );
          return;
        }

        nextCompareFrom = compareFromInput;
        nextCompareTo = compareToInput;
      }
    }

    setError(null);
    setLoading(true);
    setSelectedRange(range);

    setRequest((previous) => ({
      range,
      parameter1,
      parameter2,
      from: fromInput,
      to: toInput,
      compareFrom: nextCompareFrom,
      compareTo: nextCompareTo,
      nonce: previous.nonce + 1,
    }));
  };


  
  const reload = () => {
    setError(null);
    setLoading(true);

    setRequest((previous) => ({
      ...previous,
      nonce: previous.nonce + 1,
    }));
  };


  const isLongRange =
    request.range === "7d" ||
    request.range === "30d" ||
    (request.range === "custom" &&
      new Date(request.to).getTime() - new Date(request.from).getTime() > 24 * 60 * 60 * 1000);

  
const chartOption = useMemo(() => {
    if (!result) return {};

    const isTimeComparison =
      result.parameters.first.key === result.parameters.second.key;
    const sameUnit =
      result.parameters.first.unit === result.parameters.second.unit;
    const useSingleAxis = sameUnit;

    const firstName = isTimeComparison
      ? `${result.parameters.first.label} · Periode 1 (${result.parameters.first.unit})`
      : `${result.parameters.first.label} (${result.parameters.first.unit})`;
    const secondName = isTimeComparison
      ? `${result.parameters.second.label} · Periode 2 (${result.parameters.second.unit})`
      : `${result.parameters.second.label} (${result.parameters.second.unit})`;

    const standardTooltip = {
      trigger: "axis" as const,
      backgroundColor: "#0b1b31",
      borderColor: "#334155",
      textStyle: { color: "#e2e8f0" },
      axisPointer: { type: "cross" as const },
    };

    const comparisonTooltip = {
      ...standardTooltip,
      formatter: (params: unknown) => {
        const entries = Array.isArray(params)
          ? (params as Array<{ dataIndex?: number }>)
          : [params as { dataIndex?: number }];
        const dataIndex = entries[0]?.dataIndex ?? 0;
        const point = result.data[dataIndex];

        if (!point) return "";

        const formatValue = (value: number | null) =>
          value === null
            ? "—"
            : value.toLocaleString("id-ID", { maximumFractionDigits: 3 });

        const firstTime = formatAxisTime(point.timestamp, true, true);
        const secondTime = point.timestamp2
          ? formatAxisTime(point.timestamp2, true, true)
          : "Tidak ada sampel";

        return [
          `<div style="font-weight:600;margin-bottom:6px">Periode 1 · ${firstTime}</div>`,
          `<div>${firstName}: <strong>${formatValue(point.value1)}</strong></div>`,
          `<div style="font-weight:600;margin:8px 0 6px">Periode 2 · ${secondTime}</div>`,
          `<div>${secondName}: <strong>${formatValue(point.value2)}</strong></div>`,
        ].join("");
      },
    };

    return {
      animation: false,
      color: ["#089bb8", "#f97316"],

      tooltip: isTimeComparison ? comparisonTooltip : standardTooltip,

      legend: {
        top: 4,
        textStyle: { color: "#cbd5e1" },
        data: [firstName, secondName],
      },

      grid: {
        left: 70,
        right: useSingleAxis ? 28 : 76,
        top: 48,
        bottom: 58,
      },

      xAxis: {
        type: "category",
        boundaryGap: false,
        data: result.data.map((item) =>
          formatAxisTime(item.timestamp, isLongRange, isTimeComparison),
        ),
        axisLine: {
          lineStyle: { color: "#334155" },
        },
        axisLabel: {
          color: "#aab7c8",
          hideOverlap: true,
          rotate: isLongRange || isTimeComparison ? 25 : 0,
        },
      },

      yAxis: useSingleAxis
        ? {
            type: "value",
            name: result.parameters.first.unit,
            scale: true,
            axisLine: { lineStyle: { color: "#334155" } },
            axisLabel: { color: "#aab7c8" },
            splitLine: {
              lineStyle: { color: "rgba(148, 163, 184, 0.13)" },
            },
            nameTextStyle: { color: "#089bb8" },
          }
        : [
            {
              type: "value",
              name: result.parameters.first.unit,
              scale: true,
              axisLine: { lineStyle: { color: "#334155" } },
              axisLabel: { color: "#aab7c8" },
              splitLine: {
                lineStyle: { color: "rgba(148, 163, 184, 0.13)" },
              },
              nameTextStyle: { color: "#089bb8" },
            },
            {
              type: "value",
              name: result.parameters.second.unit,
              scale: true,
              position: "right",
              axisLine: { lineStyle: { color: "#334155" } },
              axisLabel: { color: "#aab7c8" },
              splitLine: {
                lineStyle: { color: "rgba(148, 163, 184, 0.13)" },
              },
              nameTextStyle: { color: "#f97316" },
            },
          ],

      series: [
        {
          name: firstName,
          type: "line",
          smooth: true,
          showSymbol: result.data.length <= 80,
          symbolSize: 6,
          connectNulls: false,
          yAxisIndex: 0,
          data: result.data.map((item) => item.value1),
          lineStyle: { width: 2.5 },
          areaStyle: { opacity: 0.08 },
        },
        {
          name: secondName,
          type: "line",
          smooth: true,
          showSymbol: result.data.length <= 80,
          symbolSize: 6,
          connectNulls: false,
          yAxisIndex: sameUnit ? 0 : 1,
          data: result.data.map((item) => item.value2),
          lineStyle: { width: 2.5 },
        },
      ],
    };
  }, [result, isLongRange]);


  const isTimeComparisonResult =
    result !== null &&
    result.parameters.first.key === result.parameters.second.key;


  const activeRange = selectedRange;

  return (
    <Card className="border-slate-700/70 bg-[#0b1b31] text-slate-100 shadow-lg shadow-black/10">
      <CardHeader className="gap-4 border-b border-slate-700/70 pb-5">
        <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
          <CardTitle className="flex items-center gap-3 text-lg font-semibold">
            <Activity className="size-5 text-cyan-400" />
            Riwayat Data & Analisis Beban
          </CardTitle>

          <div className="flex flex-wrap items-center gap-2">
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => applyRequest(option.value)}
                aria-pressed={activeRange === option.value}
                className={
                  activeRange === option.value
                    ? "rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-900/20"
                    : "rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm font-semibold text-slate-300 transition hover:border-cyan-500/50 hover:bg-slate-800"
                }
              >
                {option.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setSelectedRange("custom");
              }}
              aria-pressed={activeRange === "custom"}
              className={
                activeRange === "custom"
                  ? "rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white"
                  : "rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm font-semibold text-slate-300 transition hover:border-cyan-500/50 hover:bg-slate-800"
              }
            >
              Kustom
            </button>

            <button
              type="button"
              onClick={reload}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
              Muat ulang
            </button>
          </div>
        </div>

        {selectedRange === "custom" && (
          <div className="grid gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
            <label className="grid gap-2 text-sm font-medium text-slate-300">
              Dari (Tanggal & Jam WIB)
              <input
                type="datetime-local"
                step="1"
                value={fromInput}
                onChange={(event) => updateMainFromInput(event.target.value)}
                className="h-12 rounded-xl border border-slate-700 bg-[#0b1b31] px-3 text-base text-slate-100 outline-none focus:border-cyan-500"
              />
            </label>

            <label className="grid gap-2 text-sm font-medium text-slate-300">
              Sampai (Tanggal & Jam WIB)
              <input
                type="datetime-local"
                step="1"
                value={toInput}
                onChange={(event) => updateMainToInput(event.target.value)}
                className="h-12 rounded-xl border border-slate-700 bg-[#0b1b31] px-3 text-base text-slate-100 outline-none focus:border-cyan-500"
              />
            </label>

            <button
              type="button"
              onClick={() => applyRequest("custom")}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-cyan-600 px-5 font-semibold text-white transition hover:bg-cyan-500"
            >
              <CalendarClock className="size-4" />
              Terapkan
            </button>
          </div>
        )}

        {selectedRange === "custom" && parameter1 === parameter2 && (
          <div className="grid gap-4 rounded-xl border border-orange-500/30 bg-orange-500/5 p-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-300">
                Bandingkan Dari (Tanggal & Jam WIB)
              </label>
              <input
                type="datetime-local"
                step="1"
                value={compareFromInput}
                onChange={(event) => setCompareFromInput(event.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none transition focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-300">
                Bandingkan Sampai (Tanggal & Jam WIB)
              </label>
              <input
                type="datetime-local"
                step="1"
                value={compareToInput}
                onChange={(event) => setCompareToInput(event.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none transition focus:border-cyan-500"
              />
            </div>
          </div>
        )}

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
          <label className="grid gap-2 text-sm font-medium text-slate-300">
            Parameter 1
            <select
              value={parameter1}
              onChange={(event) => setParameter1(event.target.value as TrendParameterKey)}
              className="h-11 rounded-xl border border-slate-700 bg-[#0b1b31] px-3 text-sm text-slate-100 outline-none focus:border-cyan-500"
            >
              {PARAMETER_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.options.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label} ({option.unit})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <label className="grid gap-2 text-sm font-medium text-slate-300">
            Bandingkan dengan Parameter 2
            <select
              value={parameter2}
              onChange={(event) => setParameter2(event.target.value as TrendParameterKey)}
              className="h-11 rounded-xl border border-slate-700 bg-[#0b1b31] px-3 text-sm text-slate-100 outline-none focus:border-cyan-500"
            >
              {PARAMETER_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.options.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label} ({option.unit})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => applyRequest(selectedRange)}
            className="h-11 rounded-xl border border-cyan-500/50 bg-cyan-500/10 px-5 text-sm font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
          >
            Terapkan Perbandingan
          </button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"> 
          <h3 className="font-semibold text-slate-200">
            {result
              ? result.parameters.first.key === result.parameters.second.key
                ? `Grafik 1 — Perbandingan ${result.parameters.first.label} Antar Periode`
                : `Grafik 1 — Tren ${result.parameters.first.label} & ${result.parameters.second.label}`
              : "Grafik Tren Parameter PM2120"}
          </h3>
          <p className="text-xs text-slate-400">
            Klik label legenda untuk menyembunyikan/menampilkan kurva
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        <div className="relative min-h-[360px] overflow-hidden rounded-2xl border border-slate-700/70 bg-[#0e1a2e] p-2 sm:p-3">
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0e1a2e]/75 text-sm text-slate-300 backdrop-blur-[1px]">
              Mengambil data histori dari MySQL...
            </div>
          )}

          {result && result.data.length > 0 ? (
            <ReactECharts
              option={chartOption}
              notMerge
              lazyUpdate
              style={{ height: 440, width: "100%" }}
            />
          ) : !loading && !error ? (
            <div className="flex min-h-[340px] flex-col items-center justify-center gap-2 text-center text-slate-400">
              <Activity className="size-8 opacity-50" />
              <p className="font-medium">Tidak ada data pada rentang waktu ini.</p>
              <p className="text-xs">Periksa rentang tanggal atau pastikan data sudah tersimpan di MySQL.</p>
            </div>
          ) : (
            <div className="min-h-[340px]" />
          )}
        </div>        
        {result && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              {isTimeComparisonResult
                ? `${result.count.toLocaleString("id-ID")} titik grafik · satu parameter pada dua periode · interval agregasi sekitar ${result.bucketSeconds} detik`
                : `${result.count.toLocaleString("id-ID")} titik grafik · interval agregasi sekitar ${result.bucketSeconds} detik`}
            </span>

            <span>
              {isTimeComparisonResult && result.compareFrom && result.compareTo
                ? `Periode 1: ${result.from.replace("T", " ")}–${result.to.replace("T", " ")} WIB · Periode 2: ${result.compareFrom.replace("T", " ")}–${result.compareTo.replace("T", " ")} WIB`
                : `Data tersimpan MySQL · ${result.from.replace("T", " ")} sampai ${result.to.replace("T", " ")} WIB`}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
