
import { useEffect, useState } from "react";

import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  FileUp,
  FolderUp,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  UploadCloud,
} from "lucide-react";

import { API_URL } from "@/lib/socket";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const API_BASE = API_URL.replace(/\/+$/, "");

const DEVICE_ID_DEFAULT = "PM2120-001";

const MAX_FIRMWARE_SIZE = 1_800_000;
const MAX_FILE_SIZE = 10_000_000;

const ALLOWED_FILE_EXTENSIONS = [
  "json",
  "csv",
  "txt",
  "cfg",
  "ini",
  "dat",
];

interface DeviceJob {
  jobId: string;
  deviceId: string;
  kind: "firmware" | "file";
  status: string;
  progress: number;
  message: string;
  firmwareVersion?: string;
  updatedAt?: string;
}

interface ArtifactResponse {
  status: string;
  artifactId: string;
  deviceId: string;
  kind: string;
  filename: string;
  size: number;
  sha256: string;
}

interface JobResponse {
  status: string;
  jobId: string;
  deviceId: string;
  kind: string;
  message: string;
}

interface StatusResponse {
  deviceId: string;
  status: DeviceJob | null;
}

async function getApiError(response: Response): Promise<string> {
  try {
    const data = await response.json();

    return data.message ??
      `${response.status} ${response.statusText}`;

  } catch {
    return `${response.status} ${response.statusText}`;
  }
}

function formatBytes(bytes: number): string {

  if (bytes < 1024) {
    return `${bytes} bytes`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatWIB(value?: string): string {

  if (!value) {
    return "-";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function DeviceManagementPage() {

  // =====================================================
  // AUTHENTICATION
  // =====================================================

  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [connected, setConnected] = useState(false);

  const [deviceId, setDeviceId] = useState(
    DEVICE_ID_DEFAULT
  );

  const [checkingConnection, setCheckingConnection] =
    useState(false);

  const [connectionError, setConnectionError] =
    useState("");

  const [lastChecked, setLastChecked] =
    useState("");

  // =====================================================
  // FIRMWARE
  // =====================================================

  const [firmwareFile, setFirmwareFile] =
    useState<File | null>(null);

  const [firmwareVersion, setFirmwareVersion] =
    useState("1.0.2");

  // =====================================================
  // USER FILE
  // =====================================================

  const [userFile, setUserFile] =
    useState<File | null>(null);

  const [overwrite, setOverwrite] = useState(false);

  // =====================================================
  // JOB STATUS
  // =====================================================

  const [job, setJob] = useState<DeviceJob | null>(null);

  const [busyKind, setBusyKind] =
    useState<"firmware" | "file" | null>(null);

  const [operationError, setOperationError] =
    useState("");

  const [notice, setNotice] = useState("");

  // =====================================================
  // CHECK LOGIN SESSION AND LOAD DEVICE STATUS
  // =====================================================

  async function handleConnect() {

    if (!deviceId.trim()) {

      setConnectionError(
        "Device ID tidak boleh kosong."
      );

      return;
    }

    setCheckingConnection(true);

    setConnectionError("");

    try {

      const response = await apiFetch(
        `${API_BASE}/api/device-management/${encodeURIComponent(deviceId.trim())}/status`,
        { method: "GET" },
      );

      if (!response.ok) {

        throw new Error(
          await getApiError(response)
        );

      }

      const data =
        await response.json() as StatusResponse;

      setConnected(true);

      setJob(data.status ?? null);

      setLastChecked(new Date().toISOString());

      setConnectionError("");

      setNotice(
        `Sesi ${user?.role === "admin" ? "administrator" : "technician"} terverifikasi. Status perangkat berhasil dimuat.`
      );

    } catch (error) {

      setConnected(false);

      setConnectionError(
        error instanceof Error
          ? error.message
          : "Gagal menghubungi backend."
      );

    } finally {

      setCheckingConnection(false);

    }

  }

  // =====================================================
  // AUTOMATIC JOB STATUS POLLING
  // =====================================================

  useEffect(() => {

    if (!connected || !deviceId.trim()) {
      return;
    }

    let cancelled = false;

    async function refreshStatus() {

      try {

        const response = await apiFetch(
          `${API_BASE}/api/device-management/${encodeURIComponent(deviceId.trim())}/status`,
          { method: "GET" },
        );

        if (!response.ok) {

          throw new Error(
            await getApiError(response)
          );

        }

        const data =
          await response.json() as StatusResponse;

        if (!cancelled) {

          setJob(data.status ?? null);

          setLastChecked(new Date().toISOString());

          setConnectionError("");

        }

      } catch (error) {

        if (!cancelled) {

          setConnectionError(
            error instanceof Error
              ? error.message
              : "Gagal memperbarui status perangkat."
          );

        }

      }

    }

    void refreshStatus();

    const timer = window.setInterval(() => {

      void refreshStatus();

    }, 3000);

    return () => {

      cancelled = true;

      window.clearInterval(timer);

    };

  }, [connected, deviceId]);

  // =====================================================
  // UPLOAD ARTIFACT AND CREATE JOB
  // =====================================================

  async function uploadAndCreateJob(
    kind: "firmware" | "file",
    file: File,
    version: string,
    overwriteFile: boolean
  ) {

    if (!isAdmin || !connected) {

      setOperationError(
        "Hanya admin yang dapat menjalankan firmware OTA dan mengirim file ke perangkat."
      );

      return;

    }

    setBusyKind(kind);

    setOperationError("");

    setNotice("");

    try {

      // -----------------------------------------------
      // STEP 1: UPLOAD FILE TO BACKEND
      // -----------------------------------------------

      const uploadResponse = await apiFetch(
        `${API_BASE}/api/device-management/${encodeURIComponent(deviceId.trim())}/artifacts?kind=${kind}`,
        {

          method: "POST",

          headers: {

            "X-File-Name": encodeURIComponent(file.name),

            "Content-Type": "application/octet-stream",

          },

          body: file,

        }
      );

      if (!uploadResponse.ok) {

        throw new Error(
          `Upload gagal: ${await getApiError(uploadResponse)}`
        );

      }

      const artifact =
        await uploadResponse.json() as ArtifactResponse;

      setNotice(
        `File ${artifact.filename} berhasil disimpan di backend. Membuat pekerjaan perangkat...`
      );

      // -----------------------------------------------
      // STEP 2: CREATE DEVICE JOB
      // -----------------------------------------------

      const jobResponse = await apiFetch(
        `${API_BASE}/api/device-management/${encodeURIComponent(deviceId.trim())}/jobs`,
        {

          method: "POST",

          headers: {

            "Content-Type": "application/json",

          },

          body: JSON.stringify({

            artifactId: artifact.artifactId,

            version,

            overwrite: overwriteFile,

          }),

        }
      );

      if (!jobResponse.ok) {

        throw new Error(
          `Pembuatan job gagal: ${await getApiError(jobResponse)}`
        );

      }

      const created =
        await jobResponse.json() as JobResponse;

      setJob({

        jobId: created.jobId,

        deviceId,

        kind,

        status: "queued",

        progress: 0,

        message: created.message,

      });

      setNotice(
        `Job berhasil dibuat: ${created.jobId}. ESP32 sedang menunggu atau menerima perintah update.`
      );

    } catch (error) {

      setOperationError(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat mengirim pekerjaan."
      );

    } finally {

      setBusyKind(null);

    }

  }

  // =====================================================
  // FIRMWARE OTA HANDLER
  // =====================================================

  function handleFirmwareUpload() {

    if (!firmwareFile) {

      setOperationError(
        "Pilih file firmware .bin terlebih dahulu."
      );

      return;
    }

    if (!firmwareFile.name.toLowerCase().endsWith(".bin")) {

      setOperationError(
        "Firmware harus menggunakan ekstensi .bin."
      );

      return;
    }

    if (firmwareFile.size > MAX_FIRMWARE_SIZE) {

      setOperationError(
        "Ukuran firmware melebihi batas 1.800.000 byte."
      );

      return;
    }

    if (
      !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(
        firmwareFile.name
      )
    ) {

      setOperationError(
        "Nama file hanya boleh berisi huruf, angka, titik, garis bawah, dan tanda minus."
      );

      return;
    }

    if (
      !/^[A-Za-z0-9._+-]{1,31}$/.test(
        firmwareVersion.trim()
      )
    ) {

      setOperationError(
        "Format versi firmware tidak valid."
      );

      return;
    }

    void uploadAndCreateJob(
      "firmware",
      firmwareFile,
      firmwareVersion.trim(),
      false
    );

  }

  // =====================================================
  // WIRELESS FILE UPLOAD HANDLER
  // =====================================================

  function handleUserFileUpload() {

    if (!userFile) {

      setOperationError(
        "Pilih file yang akan dikirim ke MicroSD."
      );

      return;
    }

    const extension =
      userFile.name.split(".").pop()?.toLowerCase() ?? "";

    if (!ALLOWED_FILE_EXTENSIONS.includes(extension)) {

      setOperationError(
        "Ekstensi file tidak didukung."
      );

      return;
    }

    if (userFile.size > MAX_FILE_SIZE) {

      setOperationError(
        "Ukuran file melebihi 10 MB."
      );

      return;
    }

    if (
      !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(
        userFile.name
      )
    ) {

      setOperationError(
        "Nama file hanya boleh berisi huruf, angka, titik, garis bawah, dan tanda minus."
      );

      return;
    }

    void uploadAndCreateJob(
      "file",
      userFile,
      "",
      overwrite
    );

  }

  // =====================================================
  // STATUS PRESENTATION
  // =====================================================

  const progress = Math.min(
    100,
    Math.max(0, job?.progress ?? 0)
  );

  const statusColor =
    job?.status === "success"
      ? "border-green-500/40 bg-green-500/10 text-green-700"
      : job?.status === "failed"
        ? "border-red-500/40 bg-red-500/10 text-red-700"
        : "border-blue-500/40 bg-blue-500/10 text-blue-700";

  const statusText: Record<string, string> = {

    queued: "Menunggu ESP32",

    accepted: "Perintah diterima",

    downloading: "Mengunduh file",

    verifying: "Memverifikasi file",

    writing: "Menulis ke MicroSD",

    rebooting: "Restart perangkat",

    success: "Berhasil",

    failed: "Gagal",

  };

  // =====================================================
  // RENDER
  // =====================================================

  return (

    <div className="space-y-6">

      {/* PAGE HEADER */}

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">

        <div>

          <h1 className="text-2xl font-bold tracking-tight">
            Device Management
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Firmware OTA dan Wireless File Upload untuk ESP32 melalui jaringan LAN.
          </p>

        </div>

        <Badge variant="outline" className="w-fit gap-1">
          <Cpu className="size-3" />
          HTTP LAN
        </Badge>

      </div>


      {/* DEVICE AUTHENTICATION */}

      <Card>

        <CardHeader>

          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-5" />
            Koneksi dan Autentikasi
          </CardTitle>

          <CardDescription>
            Hubungkan halaman ini dengan backend dan perangkat ESP32.
          </CardDescription>

        </CardHeader>

        <CardContent className="space-y-4">

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Device ID</label>
              <Input
                value={deviceId}
                onChange={(event) => {
                  setDeviceId(event.target.value);
                  setConnected(false);
                  setJob(null);
                }}
                placeholder="PM2120-001"
              />
            </div>
            <div className="flex items-end">
              <div className="rounded-md border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
                Login aktif: <strong className="text-foreground">{user?.displayName}</strong> · Role: <strong className="text-foreground">{user?.role}</strong>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">

            <Button
              onClick={() => void handleConnect()}
              disabled={checkingConnection}
            >

              {checkingConnection ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <KeyRound className="size-4" />
              )}

              Muat Status Perangkat

            </Button>

            {connected && (

              <Badge className="bg-green-600 text-white">
                <CheckCircle2 className="size-3" />
                Akun Terautentikasi
              </Badge>

            )}

          </div>

          {connectionError && (

            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">

              <AlertCircle className="mt-0.5 size-4 shrink-0" />

              {connectionError}

            </div>

          )}

          {lastChecked && connected && (

            <p className="text-xs text-muted-foreground">
              Pemeriksaan status terakhir: {formatWIB(lastChecked)}
            </p>

          )}

          <p className="text-xs text-muted-foreground">
            Status perangkat menggunakan sesi login. Hanya admin yang dapat menjalankan OTA dan mengirim file; technician dapat melihat status pekerjaan.
          </p>

        </CardContent>

      </Card>


      {/* FIRMWARE OTA - ADMIN ONLY */}

      {isAdmin && <Card>

        <CardHeader>

          <CardTitle className="flex items-center gap-2">
            <UploadCloud className="size-5" />
            Firmware OTA
          </CardTitle>

          <CardDescription>
            Mengirim firmware hasil Export Compiled Binary dari Arduino IDE ke ESP32 tanpa kabel USB.
          </CardDescription>

        </CardHeader>

        <CardContent className="space-y-4">

          <div className="space-y-2">

            <label className="text-sm font-medium">
              File firmware (.bin)
            </label>

            <Input
              type="file"
              accept=".bin"
              onChange={(event) => {

                setFirmwareFile(
                  event.target.files?.[0] ?? null
                );

                setOperationError("");

              }}
            />

            {firmwareFile && (

              <p className="text-xs text-muted-foreground">
                {firmwareFile.name} — {formatBytes(firmwareFile.size)}
              </p>

            )}

            <p className="text-xs text-muted-foreground">
              Batas ukuran: 1.800.000 byte. Gunakan file firmware utama .bin, bukan bootloader atau partition binary.
            </p>

          </div>

          <div className="space-y-2">

            <label className="text-sm font-medium">
              Versi Firmware
            </label>

            <Input
              value={firmwareVersion}
              onChange={(event) =>
                setFirmwareVersion(event.target.value)
              }
              placeholder="1.0.2"
            />

            <p className="text-xs text-muted-foreground">
              Harus sama persis dengan FIRMWARE_VERSION pada program ESP32 yang dikompilasi.
            </p>

          </div>

          <Button
            onClick={handleFirmwareUpload}
            disabled={
              !connected ||
              !firmwareFile ||
              busyKind !== null
            }
            className="w-full sm:w-auto"
          >

            {busyKind === "firmware" ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <UploadCloud className="size-4" />
            )}

            Upload dan Mulai OTA

          </Button>

        </CardContent>

      </Card>}


      {/* WIRELESS FILE UPLOAD - ADMIN ONLY */}

      {isAdmin && <Card>

        <CardHeader>

          <CardTitle className="flex items-center gap-2">
            <FolderUp className="size-5" />
            Wireless File Upload
          </CardTitle>

          <CardDescription>
            Mengirim file dari komputer ke MicroSD ESP32 melalui backend LAN.
          </CardDescription>

        </CardHeader>

        <CardContent className="space-y-4">

          <div className="space-y-2">

            <label className="text-sm font-medium">
              Pilih file
            </label>

            <Input
              type="file"
              accept=".json,.csv,.txt,.cfg,.ini,.dat"
              onChange={(event) => {

                setUserFile(
                  event.target.files?.[0] ?? null
                );

                setOperationError("");

              }}
            />

            {userFile && (

              <p className="text-xs text-muted-foreground">
                {userFile.name} — {formatBytes(userFile.size)}
              </p>

            )}

            <p className="text-xs text-muted-foreground">
              Format: JSON, CSV, TXT, CFG, INI, DAT. Maksimum 10 MB.
            </p>

          </div>

          <label className="flex items-center gap-2 text-sm">

            <input
              type="checkbox"
              checked={overwrite}
              onChange={(event) =>
                setOverwrite(event.target.checked)
              }
              className="size-4"
            />

            Izinkan mengganti file dengan nama yang sama.

          </label>

          <div className="rounded-md bg-muted p-3">

            <p className="text-sm font-medium">
              Lokasi penyimpanan MicroSD
            </p>

            <code className="mt-1 block text-sm">
              /USER_FILES/
            </code>

          </div>

          <Button
            variant="outline"
            onClick={handleUserFileUpload}
            disabled={
              !connected ||
              !userFile ||
              busyKind !== null
            }
            className="w-full sm:w-auto"
          >

            {busyKind === "file" ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <FileUp className="size-4" />
            )}

            Kirim File ke ESP32

          </Button>

        </CardContent>

      </Card>}

      {!isAdmin && (
        <Card>
          <CardContent className="py-5 text-sm text-muted-foreground">
            Mode technician: halaman ini hanya menampilkan status pekerjaan perangkat. Pengunggahan firmware OTA dan file MicroSD hanya tersedia untuk admin.
          </CardContent>
        </Card>
      )}

      {/* OPERATION FEEDBACK */}

      {operationError && (

        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">

          <AlertCircle className="mt-0.5 size-4 shrink-0" />

          {operationError}

        </div>

      )}

      {notice && (

        <div className="flex items-start gap-2 rounded-md border border-green-500/30 bg-green-500/5 p-3 text-sm text-green-700">

          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />

          {notice}

        </div>

      )}


      {/* JOB STATUS */}

      <Card>

        <CardHeader>

          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">

            <div>

              <CardTitle className="flex items-center gap-2">

                <RefreshCw className="size-5" />

                Device Job Status

              </CardTitle>

              <CardDescription>
                Status diperbarui otomatis setiap tiga detik.
              </CardDescription>

            </div>

            <Badge variant="outline">
              {connected ? "Polling aktif" : "Belum terhubung"}
            </Badge>

          </div>

        </CardHeader>

        <CardContent className="space-y-4">

          {!job && (

            <div className="py-8 text-center text-sm text-muted-foreground">

              Belum ada pekerjaan Device Management.

            </div>

          )}

          {job && (

            <>

              <div className="flex flex-wrap items-center justify-between gap-3">

                <div>

                  <p className="text-sm font-semibold">
                    {job.kind === "firmware"
                      ? "Firmware OTA"
                      : "Wireless File Upload"}
                  </p>

                  <p className="mt-1 break-all text-xs text-muted-foreground">
                    Job ID: {job.jobId}
                  </p>

                </div>

                <Badge
                  variant="outline"
                  className={statusColor}
                >
                  {statusText[job.status] ?? job.status}
                </Badge>

              </div>

              <div className="space-y-2">

                <div className="flex justify-between text-sm">

                  <span>Progress</span>

                  <span className="font-semibold tabular-nums">
                    {progress}%
                  </span>

                </div>

                <div className="h-2 overflow-hidden rounded-full bg-muted">

                  <div
                    className="h-full rounded-full bg-primary transition-all duration-500"
                    style={{
                      width: `${progress}%`,
                    }}
                  />

                </div>

              </div>

              <div className="rounded-md bg-muted p-3">

                <p className="text-sm font-medium">
                  Pesan perangkat
                </p>

                <p className="mt-1 text-sm text-muted-foreground">
                  {job.message || "-"}
                </p>

              </div>

              {job.firmwareVersion && (

                <p className="text-sm">
                  Firmware version: <strong>{job.firmwareVersion}</strong>
                </p>

              )}

              <p className="text-xs text-muted-foreground">
                Update terakhir: {formatWIB(job.updatedAt)}
              </p>

            </>

          )}

        </CardContent>

      </Card>

    </div>

  );

}

export default DeviceManagementPage;
