import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Info,
  Settings2,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { API_URL, socket } from "@/lib/socket";

type NotificationSeverity = "critical" | "warning" | "info" | "success";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  severity: NotificationSeverity;
  source: string;
  href: string;
}

interface PM2120AlertEvent {
  id: number;
  deviceId: string;
  eventType: "ALARM" | "SETTING_CHANGE";
  parameterLabel: string;
  phaseLabel: string | null;
  message: string;
  status: "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED" | "INFO";
  startedAt: string;
  lastSeenAt: string;
}

interface MotorEvent {
  id: string;
  deviceId: string;
  eventType: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  message: string;
  timestamp: string;
}

interface MqttStatus {
  state: "CONNECTED" | "CONNECTING" | "RECONNECTING" | "DISCONNECTED";
  connected: boolean;
  lastDisconnectedAt: string | null;
  lastConnectedAt: string | null;
}

const READ_STORAGE_KEY = "ipsrs:notification-read:v1";
const MAX_NOTIFICATIONS = 40;

function readStoredIds(): string[] {
  try {
    const raw = window.localStorage.getItem(READ_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string").slice(-500)
      : [];
  } catch {
    return [];
  }
}

function hasStoredReadState(): boolean {
  try {
    return window.localStorage.getItem(READ_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

function mapPM2120Alert(event: PM2120AlertEvent): NotificationItem {
  const severity: NotificationSeverity =
    event.eventType === "SETTING_CHANGE" || event.status === "INFO"
      ? "info"
      : event.status === "RESOLVED"
        ? "success"
        : event.status === "ACKNOWLEDGED"
          ? "warning"
          : "critical";

  const title = event.eventType === "SETTING_CHANGE"
    ? "Perubahan pengaturan PM2120"
    : `Alarm ${event.parameterLabel}${event.phaseLabel ? ` · ${event.phaseLabel}` : ""}`;

  return {
    id: `pm2120-${event.id}`,
    title,
    message: event.message,
    timestamp: event.startedAt,
    severity,
    source: `PM2120 · ${event.deviceId}`,
    href: "/alerts",
  };
}

function mapMotorEvent(event: MotorEvent): NotificationItem | null {
  // Informational motor transitions remain available in the event history.
  // The notification bell is reserved for warnings and critical conditions.
  if (event.severity === "INFO") return null;

  const titleByType: Record<string, string> = {
    MOTOR_STATE_CHANGED: "Perubahan status motor",
    CONTACTOR_STATE_CHANGED: "Perubahan kontaktor",
    CONTACTOR_ANOMALY: "Anomali kontaktor",
    MOTOR_STATE_MISMATCH: "Ketidaksesuaian status motor",
  };

  return {
    id: `motor-${event.id}`,
    title: titleByType[event.eventType] ?? "Peringatan motor",
    message: event.message,
    timestamp: event.timestamp,
    severity: event.severity === "CRITICAL" ? "critical" : "warning",
    source: `Motor · ${event.deviceId}`,
    href: "/dashboard",
  };
}

function mergeNotifications(
  current: NotificationItem[],
  incoming: NotificationItem[],
): NotificationItem[] {
  const byId = new Map<string, NotificationItem>();

  for (const item of current) byId.set(item.id, item);
  for (const item of incoming) byId.set(item.id, item);

  return [...byId.values()]
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, MAX_NOTIFICATIONS);
}

function formatRelativeTime(value: string): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "Waktu tidak diketahui";

  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return "Baru saja";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} menit lalu`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} jam lalu`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)} hari lalu`;

  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(timestamp));
}

function SeverityIcon({ severity }: { severity: NotificationSeverity }) {
  const classes = {
    critical: "bg-rose-500/10 text-rose-500",
    warning: "bg-amber-500/10 text-amber-500",
    info: "bg-sky-500/10 text-sky-500",
    success: "bg-emerald-500/10 text-emerald-500",
  };

  const Icon = {
    critical: AlertTriangle,
    warning: Activity,
    info: Info,
    success: CheckCircle2,
  }[severity];

  return (
    <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${classes[severity]}`}>
      <Icon className="size-4" />
    </span>
  );
}

export function NotificationBell() {
  const navigate = useNavigate();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const previousMqttStateRef = useRef<MqttStatus["state"] | null>(null);

  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>(readStoredIds);
  const [loading, setLoading] = useState(true);
  const hasStoredReadStateRef = useRef(hasStoredReadState());

  const readIdSet = useMemo(() => new Set(readIds), [readIds]);
  const unreadCount = notifications.reduce(
    (count, item) => count + (readIdSet.has(item.id) ? 0 : 1),
    0,
  );

  useEffect(() => {
    if (hasStoredReadStateRef.current) {
      try {
        window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(readIds));
      } catch {
        // Notifications still work for this session if browser storage is blocked.
      }
    }
  }, [readIds]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadNotifications() {
      const [alertsResult, motorEventsResult] = await Promise.allSettled([
        fetch(`${API_URL}/api/pm2120/alerts?page=1&pageSize=30`, {
          signal: controller.signal,
        }).then(async (response) => {
          if (!response.ok) throw new Error(`PM2120 alerts: HTTP ${response.status}`);
          return response.json() as Promise<{ data?: PM2120AlertEvent[] }>;
        }),
        fetch(`${API_URL}/api/events?limit=50`, {
          signal: controller.signal,
        }).then(async (response) => {
          if (!response.ok) throw new Error(`Motor events: HTTP ${response.status}`);
          return response.json() as Promise<MotorEvent[]>;
        }),
      ]);

      if (!active) return;

      const incoming: NotificationItem[] = [];

      if (alertsResult.status === "fulfilled" && Array.isArray(alertsResult.value.data)) {
        incoming.push(...alertsResult.value.data.map(mapPM2120Alert));
      }

      if (motorEventsResult.status === "fulfilled" && Array.isArray(motorEventsResult.value)) {
        incoming.push(
          ...motorEventsResult.value
            .map(mapMotorEvent)
            .filter((item): item is NotificationItem => item !== null),
        );
      }

      setNotifications((current) => mergeNotifications(current, incoming));

      // On the first visit, treat the fetched history as a baseline rather
      // than presenting every old event as a brand-new notification.
      // An alarm that is still ACTIVE remains unread so it is not missed.
      if (!hasStoredReadStateRef.current) {
        const activeAlarmIds = new Set(
          alertsResult.status === "fulfilled"
            ? (alertsResult.value.data ?? [])
                .filter((event) => event.eventType === "ALARM" && event.status === "ACTIVE")
                .map((event) => `pm2120-${event.id}`)
            : [],
        );
        const baselineReadIds = incoming
          .filter((item) => !activeAlarmIds.has(item.id))
          .map((item) => item.id);

        hasStoredReadStateRef.current = true;
        setReadIds((current) => [...new Set([...current, ...baselineReadIds])].slice(-500));
      }

      setLoading(false);

      if (alertsResult.status === "rejected") {
        console.warn("[Notifications] Failed to load PM2120 alerts:", alertsResult.reason);
      }
      if (motorEventsResult.status === "rejected") {
        console.warn("[Notifications] Failed to load motor events:", motorEventsResult.reason);
      }
    }

    function handlePM2120Alert(event: PM2120AlertEvent) {
      if (!event || typeof event.id !== "number") return;
      setNotifications((current) =>
        mergeNotifications(current, [mapPM2120Alert(event)]),
      );
    }

    function handleMotorEvent(event: MotorEvent) {
      if (!event || typeof event.id !== "string") return;
      const mapped = mapMotorEvent(event);
      if (!mapped) return;

      setNotifications((current) =>
        mergeNotifications(current, [mapped]),
      );
    }

    function handleMqttStatus(status: MqttStatus) {
      const previous = previousMqttStateRef.current;
      previousMqttStateRef.current = status.state;

      // The first status is a baseline, not a newly occurring notification.
      if (previous === null || previous === status.state) return;

      if (status.state === "DISCONNECTED") {
        const timestamp = status.lastDisconnectedAt ?? new Date().toISOString();
        setNotifications((current) =>
          mergeNotifications(current, [{
            id: `mqtt-disconnected-${timestamp}`,
            title: "Koneksi MQTT terputus",
            message: "Backend kehilangan koneksi ke broker MQTT. Data realtime mungkin tidak diperbarui.",
            timestamp,
            severity: "warning",
            source: "Sistem · MQTT",
            href: "/dashboard",
          }]),
        );
      } else if (status.state === "CONNECTED" && previous === "DISCONNECTED") {
        const timestamp = status.lastConnectedAt ?? new Date().toISOString();
        setNotifications((current) =>
          mergeNotifications(current, [{
            id: `mqtt-connected-${timestamp}`,
            title: "Koneksi MQTT pulih",
            message: "Backend kembali terhubung ke broker MQTT.",
            timestamp,
            severity: "success",
            source: "Sistem · MQTT",
            href: "/dashboard",
          }]),
        );
      }
    }

    void loadNotifications();

    socket.on("pm2120:alert:changed", handlePM2120Alert);
    socket.on("motor:event", handleMotorEvent);
    socket.on("mqtt:status", handleMqttStatus);

    const refreshTimer = window.setInterval(() => {
      void loadNotifications();
    }, 30_000);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(refreshTimer);
      socket.off("pm2120:alert:changed", handlePM2120Alert);
      socket.off("motor:event", handleMotorEvent);
      socket.off("mqtt:status", handleMqttStatus);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node) {
        const clickedBell = rootRef.current?.contains(event.target);
        const clickedPanel = panelRef.current?.contains(event.target);
        if (!clickedBell && !clickedPanel) setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function markAsRead(id: string) {
    setReadIds((current) => {
      if (current.includes(id)) return current;
      return [...current, id].slice(-500);
    });
  }

  function markAllAsRead() {
    setReadIds((current) => {
      const next = new Set(current);
      for (const item of notifications) next.add(item.id);
      return [...next].slice(-500);
    });
  }

  function openNotification(item: NotificationItem) {
    markAsRead(item.id);
    setOpen(false);
    navigate(item.href);
  }

  return (
    <div className="relative" ref={rootRef}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={unreadCount > 0 ? `Notifikasi, ${unreadCount} belum dibaca` : "Notifikasi"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="relative"
      >
        {unreadCount > 0 ? (
          <BellRing className="size-5" />
        ) : (
          <Bell className="size-5" />
        )}
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-background">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

      {open && createPortal(
        <section
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Notifikasi"
          className="fixed right-4 top-[4.5rem] z-[100] flex max-h-[min(70vh,34rem)] w-96 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">Notifikasi</h3>
              <p className="text-xs text-muted-foreground">
                {unreadCount > 0
                  ? `${unreadCount} belum dibaca`
                  : "Semua notifikasi sudah dibaca"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={markAllAsRead}
                disabled={unreadCount === 0}
                className="text-xs"
              >
                <CheckCheck className="size-3.5" />
                Tandai dibaca
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Tutup notifikasi"
                onClick={() => setOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {loading && notifications.length === 0 ? (
              <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-muted-foreground">
                <Activity className="size-4 animate-pulse" />
                Memuat notifikasi...
              </div>
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Bell className="size-5" />
                </span>
                <p className="text-sm font-medium">Belum ada notifikasi</p>
                <p className="text-xs text-muted-foreground">
                  Alarm PM2120 dan peringatan motor akan muncul di sini.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {notifications.slice(0, 20).map((item) => {
                  const isRead = readIdSet.has(item.id);

                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => openNotification(item)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/70 focus-visible:bg-muted/70 focus-visible:outline-none ${
                          isRead ? "opacity-75" : "bg-muted/25"
                        }`}
                      >
                        <SeverityIcon severity={item.severity} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span className="line-clamp-1 text-sm font-medium">
                              {item.title}
                            </span>
                            {!isRead && (
                              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-rose-500" />
                            )}
                          </span>
                          <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-muted-foreground">
                            {item.message}
                          </span>
                          <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                            <span>{item.source}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeTime(item.timestamp)}</span>
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-border p-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate("/alerts");
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-primary transition-colors hover:bg-muted"
            >
              Lihat riwayat alert
              <Settings2 className="size-3.5" />
            </button>
          </div>
        </section>,
        document.body,
      )}
    </div>
  );
}
