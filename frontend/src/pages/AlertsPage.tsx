import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock3,
  Filter,
  Info,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { socket } from "@/lib/socket";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

const API_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000";
const ALERTS_PAGE_SIZE = 20;

type AlertStatus = "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED" | "INFO";
type AlertType = "ALARM" | "SETTING_CHANGE";
type Condition = "LOW" | "HIGH" | "CHANGED";

interface AlertEvent {
  id: number;
  deviceId: string;
  eventType: AlertType;
  alertKey: string | null;
  parameterKey: string;
  parameterLabel: string;
  phaseLabel: string | null;
  condition: Condition;
  actualValue: number | null;
  thresholdValue: number | null;
  previousValue: number | null;
  newValue: number | null;
  unit: string | null;
  message: string;
  status: AlertStatus;
  startedAt: string;
  lastSeenAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  changedBy: string | null;
  resolvedAt: string | null;
  durationSeconds: number;
}

interface AlertSummary {
  total: number;
  active: number;
  acknowledged: number;
  resolved: number;
  settingChanges: number;
}

interface AlertApiResponse {
  data: AlertEvent[];
  summary: AlertSummary;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

type StatusFilter = "ALL" | AlertStatus;
type TypeFilter = "ALL" | AlertType;

const EMPTY_SUMMARY: AlertSummary = {
  total: 0,
  active: 0,
  acknowledged: 0,
  resolved: 0,
  settingChanges: 0,
};

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const normalized = value.includes("+") || value.endsWith("Z")
    ? value
    : `${value.replace(" ", "T")}+07:00`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function formatValue(value: number | null, unit: string | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const decimals = unit === "PF" ? 3 : unit === "V" ? 1 : 2;
  return `${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)}${unit ? ` ${unit}` : ""}`;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remainder = safe % 60;

  if (days > 0) return `${days}h ${hours}j ${minutes}m`;
  if (hours > 0) return `${hours}j ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${remainder}d`;
  return `${remainder} detik`;
}

function StatusBadge({ status }: { status: AlertStatus }) {
  if (status === "ACTIVE") {
    return (
      <Badge variant="destructive" className="gap-1">
        <AlertTriangle className="size-3" />
        Aktif
      </Badge>
    );
  }

  if (status === "ACKNOWLEDGED") {
    return (
      <Badge className="gap-1 border border-amber-500/30 bg-amber-500/15 text-amber-400 hover:bg-amber-500/15">
        <CheckCheck className="size-3" />
        Diketahui
      </Badge>
    );
  }

  if (status === "RESOLVED") {
    return (
      <Badge className="gap-1 border border-emerald-500/30 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/15">
        <CheckCircle2 className="size-3" />
        Normal
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="gap-1 text-sky-400">
      <Info className="size-3" />
      Informasi
    </Badge>
  );
}

function TypeBadge({ eventType }: { eventType: AlertType }) {
  return eventType === "ALARM" ? (
    <Badge variant="outline" className="border-rose-500/30 text-rose-400">
      Alarm parameter
    </Badge>
  ) : (
    <Badge variant="outline" className="border-sky-500/30 text-sky-400">
      Perubahan pengaturan
    </Badge>
  );
}

function SummaryCard({
  title,
  value,
  description,
  icon,
  tone,
}: {
  title: string;
  value: number;
  description: string;
  icon: ReactNode;
  tone: "red" | "amber" | "green" | "blue";
}) {
  const toneClasses = {
    red: "bg-rose-500/10 text-rose-400 ring-rose-500/20",
    amber: "bg-amber-500/10 text-amber-400 ring-amber-500/20",
    green: "bg-emerald-500/10 text-emerald-400 ring-emerald-500/20",
    blue: "bg-sky-500/10 text-sky-400 ring-sky-500/20",
  };

  return (
    <Card className="min-w-0 border-border/70 bg-card/80">
      <CardContent className="flex items-center justify-between gap-3 p-4">
        <div className="min-w-0 space-y-1">
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="text-3xl font-semibold tabular-nums tracking-tight">
            {value.toLocaleString("id-ID")}
          </p>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <div className={`flex size-11 shrink-0 items-center justify-center rounded-xl ring-1 ${toneClasses[tone]}`}>
          {icon}
        </div>
      </CardContent>
    </Card>
  );
}

export default function AlertsPage() {
  const { user } = useAuth();
  const canAcknowledge = user?.role === "admin" || user?.role === "technician";
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [summary, setSummary] = useState<AlertSummary>(EMPTY_SUMMARY);
  const [devices, setDevices] = useState<string[]>([]);
  const [selectedDevice, setSelectedDevice] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");
  const [searchText, setSearchText] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = ALERTS_PAGE_SIZE;
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [acknowledgingId, setAcknowledgingId] = useState<number | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<AlertEvent | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    });

    if (selectedDevice !== "ALL") params.set("deviceId", selectedDevice);
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (typeFilter !== "ALL") params.set("type", typeFilter);
    if (appliedSearch) params.set("search", appliedSearch);
    if (appliedFrom && appliedTo) {
      params.set("from", `${appliedFrom}T00:00:00`);
      params.set("to", `${appliedTo}T23:59:59`);
    }

    return params.toString();
  }, [
    page,
    pageSize,
    selectedDevice,
    statusFilter,
    typeFilter,
    appliedSearch,
    appliedFrom,
    appliedTo,
  ]);

  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      try {
        const [deviceResponse, alertResponse] = await Promise.all([
          fetch(`${API_URL}/api/pm2120/devices`, { signal: controller.signal }),
          fetch(`${API_URL}/api/pm2120/alerts?${queryString}`, { signal: controller.signal }),
        ]);

        if (!deviceResponse.ok) {
          throw new Error("Gagal memuat daftar perangkat PM2120");
        }
        if (!alertResponse.ok) {
          const payload = await alertResponse.json().catch(() => null) as { message?: string } | null;
          throw new Error(payload?.message ?? "Gagal memuat riwayat alert");
        }

        const devicePayload = await deviceResponse.json() as { devices?: string[] };
        const payload = await alertResponse.json() as AlertApiResponse;

        if (controller.signal.aborted) return;

        setDevices(Array.isArray(devicePayload.devices) ? devicePayload.devices : []);
        setEvents(Array.isArray(payload.data) ? payload.data : []);
        setSummary(payload.summary ?? EMPTY_SUMMARY);
        setTotal(payload.total ?? 0);
        setTotalPages(payload.totalPages ?? 0);
        setError("");
        setLoading(false);
        setRefreshing(false);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setError(loadError instanceof Error ? loadError.message : "Terjadi kesalahan saat memuat alert");
        setLoading(false);
        setRefreshing(false);
      }
    };

    void load();
    return () => controller.abort();
  }, [queryString, refreshToken]);

  useEffect(() => {
    const handleAlertChanged = () => {
      setRefreshToken((current) => current + 1);
    };

    socket.on("pm2120:alert:changed", handleAlertChanged);
    const timer = window.setInterval(() => {
      setRefreshToken((current) => current + 1);
    }, 30_000);

    return () => {
      socket.off("pm2120:alert:changed", handleAlertChanged);
      window.clearInterval(timer);
    };
  }, []);

  const refresh = () => {
    setRefreshing(true);
    setRefreshToken((current) => current + 1);
  };

  const applyFilters = () => {
    if (Boolean(fromDate) !== Boolean(toDate)) {
      setError("Pilih tanggal awal dan tanggal akhir.");
      return;
    }
    if (fromDate && toDate && fromDate > toDate) {
      setError("Tanggal awal tidak boleh melebihi tanggal akhir.");
      return;
    }

    setError("");
    setAppliedFrom(fromDate);
    setAppliedTo(toDate);
    setAppliedSearch(searchText.trim());
    setPage(1);
    setRefreshToken((current) => current + 1);
  };

  const clearFilters = () => {
    setSelectedDevice("ALL");
    setStatusFilter("ALL");
    setTypeFilter("ALL");
    setFromDate("");
    setToDate("");
    setAppliedFrom("");
    setAppliedTo("");
    setSearchText("");
    setAppliedSearch("");
    setPage(1);
    setError("");
  };

  const acknowledge = async (eventId: number) => {
    setAcknowledgingId(eventId);
    setNotice("");
    try {
      const response = await apiFetch(
        `${API_URL}/api/pm2120/alerts/${eventId}/acknowledge`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        },
      );

      const payload = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "Gagal mengakui alert");
      }

      setNotice("Alert berhasil diakui.");
      setSelectedEvent(null);
      setRefreshToken((current) => current + 1);
    } catch (ackError) {
      setError(ackError instanceof Error ? ackError.message : "Gagal mengakui alert");
    } finally {
      setAcknowledgingId(null);
    }
  };

  const filterButtons: Array<{ label: string; value: StatusFilter; count: number }> = [
    { label: "Semua", value: "ALL", count: summary.total },
    { label: "Aktif", value: "ACTIVE", count: summary.active },
    { label: "Diketahui", value: "ACKNOWLEDGED", count: summary.acknowledged },
    { label: "Normal", value: "RESOLVED", count: summary.resolved },
    { label: "Informasi", value: "INFO", count: summary.settingChanges },
  ];

  const pageLabel = total === 0
    ? "Tidak ada data"
    : `Menampilkan ${((page - 1) * pageSize) + 1}–${Math.min(page * pageSize, total)} dari ${total.toLocaleString("id-ID")} kejadian`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-400 ring-1 ring-rose-500/20">
            <ShieldAlert className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Alerts</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Riwayat alarm parameter dan perubahan pengaturan PM2120.
            </p>
          </div>
        </div>

        <Button variant="outline" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
          Muat ulang
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Active Alerts"
          value={summary.active}
          description="Alarm yang masih berlangsung"
          icon={<AlertTriangle className="size-5" />}
          tone="red"
        />
        <SummaryCard
          title="Acknowledged"
          value={summary.acknowledged}
          description="Sudah diketahui operator"
          icon={<CheckCheck className="size-5" />}
          tone="amber"
        />
        <SummaryCard
          title="Resolved"
          value={summary.resolved}
          description="Alarm yang telah kembali normal"
          icon={<CheckCircle2 className="size-5" />}
          tone="green"
        />
        <SummaryCard
          title="Perubahan Pengaturan"
          value={summary.settingChanges}
          description="Perubahan batas dan tarif"
          icon={<SlidersHorizontal className="size-5" />}
          tone="blue"
        />
      </div>

      <Card className="border-border/70 bg-card/80">
        <CardHeader className="gap-1 pb-3">
          <div className="flex items-center gap-2">
            <Filter className="size-4 text-muted-foreground" />
            <CardTitle className="text-base">Filter kejadian</CardTitle>
          </div>
          <CardDescription>
            Saring berdasarkan status, jenis kejadian, perangkat, atau rentang tanggal WIB.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {filterButtons.map((item) => (
              <Button
                key={item.value}
                size="sm"
                variant={statusFilter === item.value ? "default" : "outline"}
                onClick={() => {
                  setStatusFilter(item.value);
                  setPage(1);
                }}
              >
                {item.label}
                <span className="ml-1 rounded-full bg-background/15 px-1.5 py-0.5 text-[10px] tabular-nums">
                  {item.count}
                </span>
              </Button>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              Perangkat
              <select
                value={selectedDevice}
                onChange={(event) => {
                  setSelectedDevice(event.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="ALL">Semua perangkat</option>
                {devices.map((device) => (
                  <option key={device} value={device}>{device}</option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              Jenis kejadian
              <select
                value={typeFilter}
                onChange={(event) => {
                  setTypeFilter(event.target.value as TypeFilter);
                  setPage(1);
                }}
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="ALL">Semua jenis</option>
                <option value="ALARM">Alarm parameter</option>
                <option value="SETTING_CHANGE">Perubahan pengaturan</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              Dari tanggal (WIB)
              <input
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              Sampai tanggal (WIB)
              <input
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              Cari kejadian
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") applyFilters();
                  }}
                  placeholder="Parameter atau pesan..."
                  className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Rentang tanggal menggunakan zona waktu Asia/Jakarta (WIB).
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="size-4" />
                Reset
              </Button>
              <Button size="sm" onClick={applyFilters}>
                Terapkan filter
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-300">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-300">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <Card className="overflow-hidden border-border/70 bg-card/80">
        <CardHeader className="flex flex-col gap-2 border-b border-border/70 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BellRing className="size-4 text-muted-foreground" />
              <CardTitle className="text-base">Riwayat Alert</CardTitle>
            </div>
            <CardDescription>{pageLabel}</CardDescription>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Activity className="size-3.5 text-emerald-400" />
            Pembaruan otomatis saat ada perubahan alert
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="flex min-h-52 items-center justify-center gap-2 text-sm text-muted-foreground">
              <RefreshCw className="size-4 animate-spin" />
              Memuat riwayat alert...
            </div>
          ) : events.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-6 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <CheckCircle2 className="size-6" />
              </div>
              <div>
                <p className="font-medium">Belum ada kejadian alert</p>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  Alert baru akan muncul setelah backend menerima data PM2120 yang melewati batas konfigurasi, atau ketika nilai pengaturan diubah.
                </p>
              </div>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="min-w-40">Waktu WIB</TableHead>
                  <TableHead>Perangkat</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Parameter</TableHead>
                  <TableHead>Nilai</TableHead>
                  <TableHead>Kondisi / Batas</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Durasi</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className="font-medium tabular-nums">
                      {formatDateTime(event.startedAt)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {event.deviceId}
                    </TableCell>
                    <TableCell>
                      <TypeBadge eventType={event.eventType} />
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{event.parameterLabel}</div>
                      {event.phaseLabel && (
                        <div className="text-xs text-muted-foreground">{event.phaseLabel}</div>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {event.eventType === "SETTING_CHANGE"
                        ? `${formatValue(event.previousValue, event.unit)} → ${formatValue(event.newValue, event.unit)}`
                        : formatValue(event.actualValue, event.unit)}
                    </TableCell>
                    <TableCell>
                      {event.eventType === "SETTING_CHANGE"
                        ? <span className="text-sky-400">Konfigurasi diubah</span>
                        : (
                          <span className={event.condition === "HIGH" ? "text-rose-400" : "text-amber-400"}>
                            {event.condition === "HIGH" ? "Melebihi batas" : "Di bawah batas"}
                            {event.thresholdValue !== null && (
                              <span className="ml-1 text-muted-foreground">
                                ({formatValue(event.thresholdValue, event.unit)})
                              </span>
                            )}
                          </span>
                        )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={event.status} />
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="size-3" />
                        {formatDuration(event.durationSeconds)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setSelectedEvent(event)}
                        >
                          Detail
                        </Button>
                        {canAcknowledge &&
                          event.eventType === "ALARM" &&
                          !event.acknowledgedBy &&
                          (event.status === "ACTIVE" || event.status === "RESOLVED") && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={acknowledgingId === event.id}
                            onClick={() => void acknowledge(event.id)}
                          >
                            {acknowledgingId === event.id ? "..." : "Akui"}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <div className="flex flex-col gap-3 border-t border-border/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">{pageLabel}</p>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Sebelumnya
              </Button>
              <span className="min-w-20 text-center text-xs tabular-nums text-muted-foreground">
                Halaman {page} / {Math.max(totalPages, 1)}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages || totalPages === 0}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              >
                Berikutnya
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {selectedEvent && (
        <Card className="border-sky-500/30 bg-card/90">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="text-base">Detail kejadian #{selectedEvent.id}</CardTitle>
              <CardDescription>{selectedEvent.deviceId} · {formatDateTime(selectedEvent.startedAt)} WIB</CardDescription>
            </div>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Tutup detail"
              onClick={() => setSelectedEvent(null)}
            >
              <X className="size-4" />
            </Button>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Parameter</p>
              <p className="mt-1 font-medium">{selectedEvent.parameterLabel} {selectedEvent.phaseLabel ?? ""}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Nilai aktual / nilai baru</p>
              <p className="mt-1 font-medium tabular-nums">
                {selectedEvent.eventType === "SETTING_CHANGE"
                  ? `${formatValue(selectedEvent.previousValue, selectedEvent.unit)} → ${formatValue(selectedEvent.newValue, selectedEvent.unit)}`
                  : formatValue(selectedEvent.actualValue, selectedEvent.unit)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Batas acuan</p>
              <p className="mt-1 font-medium tabular-nums">
                {formatValue(selectedEvent.thresholdValue, selectedEvent.unit)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Status</p>
              <div className="mt-1"><StatusBadge status={selectedEvent.status} /></div>
            </div>
            <div className="sm:col-span-2 xl:col-span-4">
              <p className="text-xs text-muted-foreground">Keterangan</p>
              <p className="mt-1 text-sm">{selectedEvent.message}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                {selectedEvent.eventType === "SETTING_CHANGE" ? "Waktu perubahan" : "Waktu status terakhir berubah"}
              </p>
              <p className="mt-1 text-sm tabular-nums">{formatDateTime(selectedEvent.lastSeenAt)}</p>
            </div>
            {selectedEvent.eventType === "SETTING_CHANGE" ? (
              <>
                <div>
                  <p className="text-xs text-muted-foreground">Diubah oleh</p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedEvent.changedBy ?? "Tidak tercatat (data sebelum audit pengguna)"}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div>
                  <p className="text-xs text-muted-foreground">Diakui oleh</p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedEvent.acknowledgedBy ?? "Belum diakui"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Waktu diakui</p>
                  <p className="mt-1 text-sm tabular-nums">{formatDateTime(selectedEvent.acknowledgedAt)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Waktu pulih</p>
                  <p className="mt-1 text-sm tabular-nums">{formatDateTime(selectedEvent.resolvedAt)}</p>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
