import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";

import {
  Terminal,
  LockKeyhole,
  Pause,
  Play,
  Trash2,
  Wifi,
  WifiOff,
  RefreshCw,
  Activity,
} from "lucide-react";

import {
  API_URL,
  socket,
} from "@/lib/socket";
import { apiFetch } from "@/lib/api";


// ==========================================================
// TYPES
// ==========================================================

type LogLevel =
  | "INFO"
  | "WARNING"
  | "ERROR"
  | "DEBUG";


interface RemoteSerialLog {

  deviceId: string;

  level: LogLevel;

  timestamp: string;

  receivedAt: string;

  message: string;

}


interface RemoteDevice {

  deviceId: string;

  status: "online" | "offline";

  lastSeenAt: string;

  uptimeMs?: number;

}


// ==========================================================
// HELPERS
// ==========================================================

function formatWIB(
  timestamp: string
): string {

  return new Intl.DateTimeFormat(
    "id-ID",
    {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }
  ).format(new Date(timestamp));

}


function levelColor(
  level: LogLevel
): string {

  switch (level) {

    case "ERROR":
      return "text-red-400";

    case "WARNING":
      return "text-yellow-400";

    case "DEBUG":
      return "text-blue-400";

    default:
      return "text-green-400";

  }

}


// ==========================================================
// MAIN PAGE
// ==========================================================

export default function RemoteSerialPage() {

  const [passcode, setPasscode] =
    useState("");

  const [token, setToken] =
    useState<string | null>(null);

  const [authenticated, setAuthenticated] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  const [devices, setDevices] =
    useState<RemoteDevice[]>([]);

  const [selectedDevice, setSelectedDevice] =
    useState("");

  const [logs, setLogs] =
    useState<RemoteSerialLog[]>([]);

  const [paused, setPaused] =
    useState(false);

  const [autoScroll, setAutoScroll] =
    useState(true);

  const [filter, setFilter] =
    useState("ALL");

  const terminalRef =
    useRef<HTMLDivElement>(null);

  const selectedDeviceRef =
    useRef("");

  const pausedRef =
    useRef(false);


  useEffect(() => {
    selectedDeviceRef.current = selectedDevice;
  }, [selectedDevice]);


  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);


  // ========================================================
  // LOGIN
  // ========================================================

  async function handleLogin(
    event: FormEvent<HTMLFormElement>
  ) {

    event.preventDefault();

    setLoading(true);
    setError("");

    try {

      const response = await apiFetch(
        `${API_URL}/api/remote-serial/access`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            passcode,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {

        throw new Error(
          result.message ?? "Authentication failed"
        );

      }

      setToken(result.token);

      setPasscode("");

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "Connection failed"
      );

    } finally {

      setLoading(false);

    }

  }


  // ========================================================
  // SOCKET AUTHENTICATION
  // ========================================================

  useEffect(() => {

    if (!token) {
      return;
    }

    function authenticateSocket() {

      socket.emit(
        "remote-serial:authenticate",
        token
      );

    }


    function handleAuthenticated(
      result: {
        devices: RemoteDevice[];
      }
    ) {

      setAuthenticated(true);

      setDevices(result.devices);

      setError("");

      if (
        !selectedDeviceRef.current &&
        result.devices.length > 0
      ) {

        setSelectedDevice(
          result.devices[0].deviceId
        );

      }

    }


    function handleDevices(
      list: RemoteDevice[]
    ) {

      setDevices(list);

      if (
        !selectedDeviceRef.current &&
        list.length > 0
      ) {

        setSelectedDevice(
          list[0].deviceId
        );

      }

    }


    function handleLog(
      log: RemoteSerialLog
    ) {

      if (
        log.deviceId !== selectedDeviceRef.current ||
        pausedRef.current
      ) {
        return;
      }

      setLogs((previous) => [

        ...previous.slice(-499),

        log,

      ]);

    }


    function handleStatus(
      status: RemoteDevice
    ) {

      setDevices((previous) => {

        const exists = previous.some(
          item => item.deviceId === status.deviceId
        );

        if (!exists) {
          return [...previous, status];
        }

        return previous.map(item =>
          item.deviceId === status.deviceId
            ? status
            : item
        );

      });

    }


    function handleError(
      result: { message: string }
    ) {

      setError(result.message);

    }


    function handleExpired() {

      setAuthenticated(false);

      setToken(null);

      setSelectedDevice("");

      setLogs([]);

      setError(
        "Access token expired. Please login again."
      );

    }


    socket.on(
      "connect",
      authenticateSocket
    );

    socket.on(
      "remote-serial:authenticated",
      handleAuthenticated
    );

    socket.on(
      "remote-serial:devices",
      handleDevices
    );

    socket.on(
      "esp32:log",
      handleLog
    );

    socket.on(
      "esp32:status",
      handleStatus
    );

    socket.on(
      "remote-serial:error",
      handleError
    );

    socket.on(
      "remote-serial:expired",
      handleExpired
    );

    if (socket.connected) {
      authenticateSocket();
    }

    return () => {

      socket.off("connect", authenticateSocket);

      socket.off(
        "remote-serial:authenticated",
        handleAuthenticated
      );

      socket.off(
        "remote-serial:devices",
        handleDevices
      );

      socket.off(
        "esp32:log",
        handleLog
      );

      socket.off(
        "esp32:status",
        handleStatus
      );

      socket.off(
        "remote-serial:error",
        handleError
      );

      socket.off(
        "remote-serial:expired",
        handleExpired
      );

    };

  }, [token]);


  // ========================================================
  // SUBSCRIBE DEVICE
  // ========================================================

  useEffect(() => {

    if (
      !authenticated ||
      !selectedDevice
    ) {
      return;
    }

    socket.emit(
      "remote-serial:subscribe",
      selectedDevice
    );

    return () => {

      socket.emit(
        "remote-serial:unsubscribe",
        selectedDevice
      );

    };

  }, [authenticated, selectedDevice]);


  // ========================================================
  // AUTO SCROLL
  // ========================================================

  useEffect(() => {

    if (
      autoScroll &&
      !paused &&
      terminalRef.current
    ) {

      terminalRef.current.scrollTop =
        terminalRef.current.scrollHeight;

    }

  }, [logs, autoScroll, paused]);


  // ========================================================
  // FILTER
  // ========================================================

  const visibleLogs = useMemo(() => {

    if (filter === "ALL") {
      return logs;
    }

    return logs.filter(
      item => item.level === filter
    );

  }, [logs, filter]);


  const currentDevice = devices.find(
    item => item.deviceId === selectedDevice
  );


  // ========================================================
  // LOGOUT
  // ========================================================

  function handleLogout() {

    socket.emit("remote-serial:logout");

    setToken(null);

    setAuthenticated(false);

    setSelectedDevice("");

    setDevices([]);

    setLogs([]);

    setError("");

  }


  // ========================================================
  // LOGIN SCREEN
  // ========================================================

  if (!token) {

    return (

      <div className="mx-auto max-w-md py-16">

        <div className="rounded-xl border bg-card p-8 shadow-sm">

          <div className="mb-6 flex justify-center">

            <div className="rounded-xl bg-primary p-4 text-primary-foreground">

              <LockKeyhole size={30} />

            </div>

          </div>

          <h1 className="text-center text-2xl font-bold">
            Remote Serial Monitor
          </h1>

          <p className="mt-2 text-center text-sm text-muted-foreground">
            Enter the access password to monitor ESP32 devices.
          </p>

          <form
            onSubmit={handleLogin}
            className="mt-8 space-y-4"
          >

            <input
              type="password"
              value={passcode}
              onChange={event =>
                setPasscode(event.target.value)
              }
              placeholder="Remote Serial access password"
              required
              className="w-full rounded-lg border bg-background px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary"
            />

            {error && (

              <p className="text-sm text-red-500">
                {error}
              </p>

            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >

              {loading
                ? "Authenticating..."
                : "Connect to Remote Monitor"}

            </button>

          </form>

        </div>

      </div>

    );

  }


  // ========================================================
  // CONNECTING SCREEN
  // ========================================================

  if (!authenticated) {

    return (

      <div className="flex min-h-80 flex-col items-center justify-center gap-3">

        <RefreshCw
          className="animate-spin"
          size={30}
        />

        <p className="text-sm text-muted-foreground">
          Connecting to Remote Serial Monitor...
        </p>

        {error && (

          <p className="text-sm text-red-500">
            {error}
          </p>

        )}

      </div>

    );

  }


  // ========================================================
  // TERMINAL PAGE
  // ========================================================

  return (

    <div className="space-y-6">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>

          <div className="flex items-center gap-2">

            <Terminal size={25} />

            <h1 className="text-2xl font-bold">
              Remote Serial Monitor
            </h1>

          </div>

          <p className="mt-1 text-sm text-muted-foreground">
            Live diagnostic output from ESP32 devices.
          </p>

        </div>

        <button
          onClick={handleLogout}
          className="rounded-lg border px-4 py-2 text-sm hover:bg-muted"
        >
          Logout
        </button>

      </div>


      {/* DEVICE STATUS */}

      <div className="grid gap-4 md:grid-cols-3">

        <div className="rounded-xl border bg-card p-4">

          <p className="text-xs text-muted-foreground">
            Selected Device
          </p>

          <div className="mt-2 flex items-center gap-2">

            <Activity size={18} />

            <span className="font-semibold">
              {selectedDevice || "No device selected"}
            </span>

          </div>

        </div>


        <div className="rounded-xl border bg-card p-4">

          <p className="text-xs text-muted-foreground">
            Device Connection
          </p>

          <div className="mt-2 flex items-center gap-2">

            {currentDevice?.status === "online" ? (

              <Wifi
                size={18}
                className="text-green-500"
              />

            ) : (

              <WifiOff
                size={18}
                className="text-red-500"
              />

            )}

            <span className="font-semibold">
              {currentDevice?.status ?? "Waiting"}
            </span>

          </div>

        </div>


        <div className="rounded-xl border bg-card p-4">

          <p className="text-xs text-muted-foreground">
            Received Logs
          </p>

          <p className="mt-2 text-xl font-bold">
            {logs.length}
          </p>

        </div>

      </div>


      {/* DEVICE SELECTOR */}

      <div className="flex flex-wrap items-center gap-3">

        <label className="text-sm font-medium">
          ESP32 Device:
        </label>

        <select
          value={selectedDevice}
          onChange={event => {

            const nextDevice = event.target.value;

            // Bersihkan log perangkat sebelumnya.
            setLogs([]);

            // Pilih perangkat baru.
            setSelectedDevice(nextDevice);

          }}
          className="min-w-52 rounded-lg border bg-background px-3 py-2 text-sm"
        >

          <option value="">
            Select device
          </option>

          {devices.map(device => (

            <option
              key={device.deviceId}
              value={device.deviceId}
            >
              {device.deviceId} — {device.status}
            </option>

          ))}

        </select>

        <button
          onClick={() => setLogs([])}
          className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted"
        >

          <Trash2 size={15} />

          Clear

        </button>

      </div>


      {/* TERMINAL TOOLBAR */}

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div className="flex items-center gap-2">

          <span className="text-sm font-medium">
            Log Filter
          </span>

          <select
            value={filter}
            onChange={event =>
              setFilter(event.target.value)
            }
            className="rounded-lg border bg-background px-3 py-2 text-sm"
          >

            <option value="ALL">All Levels</option>
            <option value="INFO">INFO</option>
            <option value="WARNING">WARNING</option>
            <option value="ERROR">ERROR</option>
            <option value="DEBUG">DEBUG</option>

          </select>

        </div>


        <div className="flex flex-wrap items-center gap-2">

          <button
            onClick={() => setPaused(!paused)}
            className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted"
          >

            {paused ? (
              <Play size={15} />
            ) : (
              <Pause size={15} />
            )}

            {paused ? "Resume" : "Pause"}

          </button>


          <label className="flex items-center gap-2 text-sm">

            <input
              type="checkbox"
              checked={autoScroll}
              onChange={event =>
                setAutoScroll(event.target.checked)
              }
            />

            Auto Scroll

          </label>

        </div>

      </div>


      {/* TERMINAL */}

      <div className="overflow-hidden rounded-xl border border-slate-700 bg-[#0b1120] shadow-lg">

        <div className="flex items-center justify-between border-b border-slate-700 px-4 py-3">

          <div className="flex items-center gap-2">

            <Terminal
              size={17}
              className="text-green-400"
            />

            <span className="font-mono text-sm text-slate-200">
              ESP32 Serial Output
            </span>

          </div>

          <span className="text-xs text-slate-400">
            WIB · Live only
          </span>

        </div>


        <div
          ref={terminalRef}
          className="h-[60vh] min-h-80 overflow-y-auto p-4 font-mono text-xs md:text-sm"
        >

          {visibleLogs.length === 0 ? (

            <div className="flex h-full items-center justify-center text-slate-500">

              {selectedDevice
                ? "Waiting for ESP32 serial output..."
                : "Select an ESP32 device to start monitoring."}

            </div>

          ) : (

            visibleLogs.map((log, index) => (

              <div
                key={`${log.deviceId}-${log.receivedAt}-${index}`}
                className="mb-1 flex flex-wrap gap-x-3 gap-y-1 leading-6"
              >

                <span className="text-slate-500">
                  {formatWIB(log.timestamp)}
                </span>

                <span
                  className={`font-bold ${levelColor(log.level)}`}
                >
                  [{log.level}]
                </span>

                <span className="break-all text-slate-200">
                  {log.message}
                </span>

              </div>

            ))

          )}

        </div>

        <div className="border-t border-slate-700 px-4 py-2 text-xs text-slate-500">

          {paused
            ? "Display paused. Incoming messages are not retained."
            : "Live streaming. Logs are held in browser memory only."}

          <span className="float-right">
            {visibleLogs.length} / 500
          </span>

        </div>

      </div>

    </div>

  );

}