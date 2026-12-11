import express from "express";
import cors from "cors";

import { createServer } from "node:http";

import { env } from "./config/env.js";
import authRoutes from "./routes/authRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import { ensureAuthSchema } from "./services/authService.js";
import {
  requireAuth,
  requireCsrf,
  requireRole,
} from "./middleware/authMiddleware.js";

import {
  getAllMotorData,
  getMotorData,
} from "./services/motorStore.js";

import {
  createSocketServer,
} from "./socket/socketServer.js";

import {
  verifyRemoteSerialPasscode,
  createRemoteSerialToken,
} from "./services/remoteSerialAuth.js";

import {
  startMqttClient,
} from "./mqtt/mqttClient.js";

import {
  getMqttStatus,
} from "./services/mqttStatusStore.js";

import {
  invalidatePM2120AlertSettingsCache,
  startTelegramBot,
  stopTelegramBot,
} from "./services/telegramService.js";

import {
  getMotorEvents,
  getMotorEventById,
} from "./services/motorEventStore.js";

import {
  getAllPowerData,
  getPowerData,
} from "./services/powerStore.js";

import {
  getPowerHistory,
} from "./repositories/powerRepository.js";

import {
  getPowerChart,
  type ChartRange,
} from "./repositories/powerRepository.js";

import {
  getAllPM2120Data,
  getPM2120Data,
  getCurrentWIBTimestamp,
} from "./services/pm2120Store.js";

import {
  getPM2120History,
  getPM2120HistoryCount,
  getPM2120DashboardPowerStats,
  getPM2120Trend,
  PM2120_TREND_PARAMETERS,
  type PM2120TrendParameter,
  getPM2120ExportHistory,
  getPM2120ExportHistoryCount,
  getPM2120EnergyBaseline,
  PM2120_EXPORT_FIELD_COLUMNS,
  type PM2120ExportField,
  savePM2120TelemetryBatch,
  getPM2120DeviceIds,
  getPM2120AlertEvents,
  getPM2120AlertSummary,
  acknowledgePM2120AlertEvent,
  recordPM2120AlertSettingChanges,
  type PM2120AlertEventStatus,
  type PM2120AlertEventType,

  getPM2120AlertSettings,
  savePM2120AlertSettings,
  type PM2120AlertSettingsInput,
} from "./repositories/pm2120Repository.js";

import {
  pm2120StorageTelemetrySchema,
  type PM2120Telemetry,
} from "./schemas/pm2120.schema.js";

import {
  randomUUID,
  randomBytes,
  createHash,
  timingSafeEqual,
} from "node:crypto";

import {
  mkdir,
  writeFile,
} from "node:fs/promises";

import path from "node:path";

const app = express();

app.use(
  cors({
    origin: env.frontendUrl,
    credentials: true,
  })
);

app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);

app.get("/api/health", (_req, res) => {

  res.json({
    status: "ok",
    service: "motor-monitoring-backend",
    timestamp: getCurrentWIBTimestamp(),
  });

});

// ==========================================================
// REMOTE SERIAL ACCESS
// ==========================================================

const remoteSerialAttempts = new Map<
  string,
  {
    count: number;
    resetAt: number;
  }
>();


app.post(
  "/api/remote-serial/access",
  requireAuth,
  requireCsrf,
  requireRole("admin", "technician"),
  (req, res) => {

    if (
      !env.remoteSerialAccessKey ||
      env.remoteSerialTokenSecret.length < 32
    ) {

      res.status(503).json({
        message: "Remote Serial authentication is not configured",
      });

      return;
    }

    const ip = req.ip ?? "unknown";

    const now = Date.now();

    let attempt = remoteSerialAttempts.get(ip);

    if (
      !attempt ||
      now > attempt.resetAt
    ) {

      attempt = {
        count: 0,
        resetAt: now + 15 * 60 * 1000,
      };

    }

    if (attempt.count >= 5) {

      res.status(429).json({
        message: "Too many failed attempts. Try again later.",
      });

      return;
    }

    const passcode =
      typeof req.body?.passcode === "string"
        ? req.body.passcode
        : "";

    if (!verifyRemoteSerialPasscode(passcode)) {

      attempt.count++;

      remoteSerialAttempts.set(
        ip,
        attempt
      );

      res.status(401).json({
        message: "Invalid access password",
      });

      return;
    }

    remoteSerialAttempts.delete(ip);

    try {

      const token = createRemoteSerialToken();

      res.status(200).json({

        token,

        expiresInSeconds: 8 * 60 * 60,

      });

    } catch (error) {

      console.error(
        "[REMOTE SERIAL] Token creation failed:",
        error
      );

      res.status(500).json({
        message: "Failed to create access token",
      });

    }

  }
);

app.get("/api/motors", (_req, res) => {
  res.json(getAllMotorData());
});

app.get("/api/motors/:deviceId", (req, res) => {
  const deviceId = String(req.params.deviceId);

  const motor = getMotorData(deviceId);

  if (!motor) {
    res.status(404).json({
      message: "Motor not found",
    });
    return;
  }

  res.json(motor);
});

app.get("/api/mqtt/status", (_req, res) => {
  res.json(getMqttStatus());
});

app.get("/api/events", (req, res) => {
  const deviceId =
    typeof req.query.deviceId === "string"
      ? req.query.deviceId
      : undefined;

  const rawLimit = Number(req.query.limit ?? 100);

  const limit = Number.isFinite(rawLimit)
    ? Math.min(
        Math.max(Math.trunc(rawLimit), 1),
        500
      )
    : 100;

  const events = getMotorEvents(
    deviceId,
    limit
  );

  res.json(events);
});

app.get(
  "/api/power/:deviceId/chart",
  async (req, res) => {
    try {
      const deviceId = String(req.params.deviceId);

      const range = String(
        req.query.range ?? "1h"
      );

      const validRanges = [
        "1h",
        "24h",
        "7d",
        "30d",
      ];

      if (!validRanges.includes(range)) {
        res.status(400).json({
          message: "Invalid chart range",
          allowedRanges: validRanges,
        });

        return;
      }

      const data = await getPowerChart(
        deviceId,
        range as ChartRange
      );

      res.json({
        deviceId,
        range,
        count: data.length,
        data,
      });
    } catch (error) {
      console.error(
        "[API] Power chart error:",
        error
      );

      res.status(500).json({
        message: "Failed to load power chart",
      });
    }
  }
);

app.get("/api/events/:eventId", (req, res) => {
  const eventId = String(req.params.eventId);

  const event = getMotorEventById(eventId);

  if (!event) {
    res.status(404).json({
      message: "Event not found",
    });

    return;
  }

  res.json(event);
});

const httpServer = createServer(app);

const io = createSocketServer(httpServer);

const mqttClient = startMqttClient(io);

// Telegram command polling, scheduled telemetry, and daily reports.
startTelegramBot();


/* ==========================================================
   DEVICE MANAGEMENT - LAN OTA AND FILE UPLOAD
   ========================================================== */

type DeviceManagementKind = "firmware" | "file";

interface DeviceArtifact {
  artifactId: string;
  deviceId: string;
  kind: DeviceManagementKind;
  filename: string;
  filePath: string;
  sha256: string;
  size: number;
}

interface DeviceManagementCommand {
  jobId: string;
  deviceId: string;
  kind: DeviceManagementKind;
  downloadUrl: string;
  sha256: string;
  filename: string;
  size: number;
  version: string;
  overwrite: boolean;
}

interface DeviceManagementJob {
  jobId: string;
  deviceId: string;
  kind: DeviceManagementKind;
  status: string;
  progress: number;
  message: string;
  firmwareVersion?: string;
  createdAt: string;
  updatedAt: string;
}

interface DeviceDownloadToken {
  deviceId: string;
  artifactId: string;
  expiresAt: number;
  uses: number;
}

const deviceArtifacts =
  new Map<string, DeviceArtifact>();

const deviceDownloadTokens =
  new Map<string, DeviceDownloadToken>();

const deviceJobs =
  new Map<string, DeviceManagementJob>();

const pendingDeviceCommands =
  new Map<string, DeviceManagementCommand>();

const artifactDirectory = path.resolve(
  process.cwd(),
  "uploads",
  "device-artifacts"
);


// ==========================================================
// AUTHENTICATION HELPERS
// ==========================================================

function safeSecretCompare(
  supplied: string,
  expected: string
): boolean {

  if (!supplied || !expected) {
    return false;
  }

  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);

  return (
    a.length === b.length &&
    timingSafeEqual(a, b)
  );
}


function validDeviceId(deviceId: string): boolean {

  return /^[A-Za-z0-9_-]{1,64}$/.test(deviceId);

}



function isDeviceAuthorized(
  req: express.Request
): boolean {

  return safeSecretCompare(
    req.header("X-Device-Token") ?? "",
    env.deviceManagementDeviceToken
  );

}


// ==========================================================
// 1. UPLOAD ARTIFACT FROM WEBSITE
// ==========================================================

app.post(
  "/api/device-management/:deviceId/artifacts",
  requireAuth,
  requireCsrf,
  requireRole("admin"),

  express.raw({
    type: "application/octet-stream",
    limit: "10mb",
  }),

  async (req, res) => {

    try {

      const deviceId = String(req.params.deviceId);

      if (!validDeviceId(deviceId)) {

        res.status(400).json({
          message: "Invalid device ID",
        });

        return;
      }

      const kind = String(req.query.kind ?? "");

      if (
        kind !== "firmware" &&
        kind !== "file"
      ) {

        res.status(400).json({
          message: "Kind must be firmware or file",
        });

        return;
      }

      const encodedFilename = String(
        req.header("X-File-Name") ?? ""
      );

      let filename: string;

      try {

        filename = decodeURIComponent(
          encodedFilename
        );

      } catch {

        res.status(400).json({
          message: "Invalid filename encoding",
        });

        return;
      }

      if (
        !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(
          filename
        )
      ) {

        res.status(400).json({
          message: "Invalid filename",
        });

        return;
      }

      const extension = path.extname(
        filename
      ).toLowerCase();

      if (
        kind === "firmware" &&
        extension !== ".bin"
      ) {

        res.status(400).json({
          message: "Firmware must be a .bin file",
        });

        return;
      }

      const allowedFileExtensions = [
        ".json",
        ".csv",
        ".txt",
        ".cfg",
        ".ini",
        ".dat",
      ];

      if (
        kind === "file" &&
        !allowedFileExtensions.includes(extension)
      ) {

        res.status(400).json({
          message: "File extension is not allowed",
        });

        return;
      }

      if (!Buffer.isBuffer(req.body)) {

        res.status(400).json({
          message: "Invalid binary upload",
        });

        return;
      }

      const buffer = req.body as Buffer;

      if (buffer.length === 0) {

        res.status(400).json({
          message: "Empty file",
        });

        return;
      }

      // 1.8 MB limit for current OTA partition plan.
      const maxSize =
        kind === "firmware"
          ? 1_800_000
          : 10_000_000;

      if (buffer.length > maxSize) {

        res.status(413).json({
          message: "File exceeds allowed size",
          maximumBytes: maxSize,
          actualBytes: buffer.length,
        });

        return;
      }

      const artifactId = randomUUID();

      const sha256 = createHash("sha256")
        .update(buffer)
        .digest("hex");

      const deviceDirectory = path.join(
        artifactDirectory,
        deviceId
      );

      await mkdir(
        deviceDirectory,
        { recursive: true }
      );

      const filePath = path.join(
        deviceDirectory,
        `${artifactId}${extension}`
      );

      await writeFile(
        filePath,
        buffer,
        { flag: "wx" }
      );

      const artifact: DeviceArtifact = {

        artifactId,
        deviceId,
        kind,
        filename,
        filePath,
        sha256,
        size: buffer.length,

      };

      deviceArtifacts.set(
        artifactId,
        artifact
      );

      res.status(201).json({

        status: "UPLOADED",
        artifactId,
        deviceId,
        kind,
        filename,
        size: buffer.length,
        sha256,

      });

      console.log(
        `[DEVICE MANAGEMENT] ARTIFACT UPLOADED: ${deviceId} | ${kind} | ${filename}`
      );

    } catch (error) {

      console.error(
        "[DEVICE MANAGEMENT] Artifact upload error:",
        error
      );

      res.status(500).json({
        message: "Artifact upload failed",
      });

    }

  }
);


// ==========================================================
// 2. CREATE UPDATE JOB
// ==========================================================

app.post(
  "/api/device-management/:deviceId/jobs",
  requireAuth,
  requireCsrf,
  requireRole("admin"),

  async (req, res) => {

    try {

      const deviceId = String(req.params.deviceId);

      if (!validDeviceId(deviceId)) {

        res.status(400).json({
          message: "Invalid device ID",
        });

        return;
      }

      if (!env.deviceManagementDeviceToken) {

        res.status(503).json({
          message: "Device token is not configured",
        });

        return;
      }

      if (
        !env.deviceManagementBaseUrl.startsWith("http://")
      ) {

        res.status(503).json({
          message: "LAN HTTP base URL is not configured",
        });

        return;
      }

      const artifactId =
        typeof req.body?.artifactId === "string"
          ? req.body.artifactId
          : "";

      const artifact = deviceArtifacts.get(
        artifactId
      );

      if (
        !artifact ||
        artifact.deviceId !== deviceId
      ) {

        res.status(404).json({
          message: "Artifact not found for this device",
        });

        return;
      }

      const version =
        typeof req.body?.version === "string"
          ? req.body.version
          : "";

      const overwrite =
        req.body?.overwrite === true;

      if (
        artifact.kind === "firmware" &&
        !/^[A-Za-z0-9._+-]{1,31}$/.test(version)
      ) {

        res.status(400).json({
          message: "Valid firmware version is required",
        });

        return;
      }

      const activeJob = Array.from(
        deviceJobs.values()
      ).find(job =>
        job.deviceId === deviceId &&
        !["success", "failed"].includes(job.status)
      );

      if (activeJob) {

        res.status(409).json({
          message: "This device already has an active job",
          jobId: activeJob.jobId,
        });

        return;
      }

      const jobId = randomUUID();

      const downloadToken = randomBytes(32)
        .toString("hex");

      deviceDownloadTokens.set(
        downloadToken,
        {
          deviceId,
          artifactId,
          expiresAt: Date.now() + 10 * 60 * 1000,
          uses: 0,
        }
      );

      const downloadUrl =
        `${env.deviceManagementBaseUrl}` +
        `/api/device-management/${encodeURIComponent(deviceId)}` +
        `/artifacts/${artifactId}/download` +
        `?token=${downloadToken}`;

      const command: DeviceManagementCommand = {

        jobId,
        deviceId,
        kind: artifact.kind,
        downloadUrl,
        sha256: artifact.sha256,
        filename: artifact.filename,
        size: artifact.size,
        version,
        overwrite,

      };

      const job: DeviceManagementJob = {

        jobId,
        deviceId,
        kind: artifact.kind,
        status: "queued",
        progress: 0,
        message: "Waiting for ESP32",
        createdAt: getCurrentWIBTimestamp(),
        updatedAt: getCurrentWIBTimestamp(),

      };

      deviceJobs.set(jobId, job);

      pendingDeviceCommands.set(
        deviceId,
        command
      );

      io.emit(
        "device-management:status",
        job
      );

      res.status(202).json({

        status: "QUEUED",
        jobId,
        deviceId,
        kind: artifact.kind,
        message: "Waiting for ESP32 to receive the job",

      });

      console.log(
        `[DEVICE MANAGEMENT] JOB CREATED: ${deviceId} | ${jobId}`
      );

    } catch (error) {

      console.error(
        "[DEVICE MANAGEMENT] Job creation error:",
        error
      );

      res.status(500).json({
        message: "Failed to create device job",
      });

    }

  }
);


// ==========================================================
// 3. ESP32 POLLS FOR PENDING COMMAND
// ==========================================================

app.get(
  "/api/device-management/:deviceId/command",

  (req, res) => {

    if (!env.deviceManagementDeviceToken) {

      res.status(503).json({
        message: "Device token is not configured",
      });

      return;
    }

    if (!isDeviceAuthorized(req)) {

      res.status(401).json({
        message: "Unauthorized device",
      });

      return;
    }

    const deviceId = String(req.params.deviceId);

    if (!validDeviceId(deviceId)) {

      res.status(400).json({
        message: "Invalid device ID",
      });

      return;
    }

    const command = pendingDeviceCommands.get(
      deviceId
    );

    if (!command) {

      res.status(204).end();

      return;
    }

    res.json(command);

  }
);


// ==========================================================
// 4. DOWNLOAD ARTIFACT TO ESP32
// ==========================================================

app.get(
  "/api/device-management/:deviceId/artifacts/:artifactId/download",

  (req, res) => {

    const deviceId = String(req.params.deviceId);
    const artifactId = String(req.params.artifactId);

    const token = String(req.query.token ?? "");

    const tokenData = deviceDownloadTokens.get(
      token
    );

    if (
      !tokenData ||
      tokenData.deviceId !== deviceId ||
      tokenData.artifactId !== artifactId ||
      tokenData.expiresAt < Date.now() ||
      tokenData.uses >= 3
    ) {

      res.status(403).json({
        message: "Invalid or expired download token",
      });

      return;
    }

    const artifact = deviceArtifacts.get(
      artifactId
    );

    if (
      !artifact ||
      artifact.deviceId !== deviceId
    ) {

      res.status(404).json({
        message: "Artifact not found",
      });

      return;
    }

    tokenData.uses++;

    res.setHeader(
      "Cache-Control",
      "no-store"
    );

    res.download(
      artifact.filePath,
      artifact.filename,
      (error) => {

        if (error && !res.headersSent) {

          res.status(500).json({
            message: "Artifact download failed",
          });

        }

      }
    );

  }
);


// ==========================================================
// 5. RECEIVE ESP32 UPDATE STATUS
// ==========================================================

app.post(
  "/api/device-management/:deviceId/jobs/:jobId/status",

  (req, res) => {

    if (!env.deviceManagementDeviceToken) {

      res.status(503).json({
        message: "Device token is not configured",
      });

      return;
    }

    if (!isDeviceAuthorized(req)) {

      res.status(401).json({
        message: "Unauthorized device",
      });

      return;
    }

    const deviceId = String(req.params.deviceId);
    const jobId = String(req.params.jobId);

    const job = deviceJobs.get(jobId);

    if (
      !job ||
      job.deviceId !== deviceId
    ) {

      res.status(404).json({
        message: "Job not found",
      });

      return;
    }

    const allowedStatuses = [
      "accepted",
      "downloading",
      "verifying",
      "writing",
      "rebooting",
      "success",
      "failed",
    ];

    const status = String(
      req.body?.status ?? ""
    );

    if (!allowedStatuses.includes(status)) {

      res.status(400).json({
        message: "Invalid job status",
      });

      return;
    }

    const rawProgress = Number(
      req.body?.progress ?? job.progress
    );

    const progress = Number.isFinite(rawProgress)
      ? Math.min(Math.max(rawProgress, 0), 100)
      : job.progress;

    const message =
      typeof req.body?.message === "string"
        ? req.body.message.slice(0, 200)
        : "";

    const updatedJob: DeviceManagementJob = {

      ...job,

      status,

      progress,

      message,

      updatedAt: getCurrentWIBTimestamp(),

      firmwareVersion:
        typeof req.body?.firmwareVersion === "string"
          ? req.body.firmwareVersion
          : job.firmwareVersion,

    };

    deviceJobs.set(
      jobId,
      updatedJob
    );

    // Once ESP32 accepts the command,
    // stop returning it on subsequent polls.
    if (
      status === "accepted" ||
      status === "failed" ||
      status === "success"
    ) {

      const pending =
        pendingDeviceCommands.get(deviceId);

      if (pending?.jobId === jobId) {

        pendingDeviceCommands.delete(deviceId);

      }

    }

    io.emit(
      "device-management:status",
      updatedJob
    );

    res.json({

      status: "STATUS_RECEIVED",
      jobId,
      deviceStatus: status,

    });

  }
);


// ==========================================================
// 6. GET LATEST DEVICE MANAGEMENT STATUS
// ==========================================================

app.get(
  "/api/device-management/:deviceId/status",
  requireAuth,
  requireRole("admin", "technician"),

  (req, res) => {

    const deviceId = String(req.params.deviceId);

    const jobs = Array.from(
      deviceJobs.values()
    ).filter(job =>
      job.deviceId === deviceId
    );

    const latestJob =
      jobs.length > 0
        ? jobs[jobs.length - 1]
        : null;

    res.json({

      deviceId,

      status: latestJob,

    });

  }
);


// ==========================================
// PM2120 STORAGE BULK UPLOAD
// ==========================================

app.post(
  "/api/pm2120/:deviceId/storage/bulk",

  express.raw({
    type: "application/x-ndjson",
    limit: "100mb",
  }),

  async (req, res) => {

    const deviceId = String(req.params.deviceId);

    // ======================================
    // 1. AUTHENTICATION
    // ======================================

    if (!env.pm2120StorageToken) {

      res.status(503).json({
        message: "Storage token is not configured",
      });

      return;
    }

    const authorization =
      req.headers.authorization ?? "";

    if (
      authorization !==
      `Bearer ${env.pm2120StorageToken}`
    ) {

      res.status(401).json({
        message: "Unauthorized storage request",
      });

      return;
    }

    // ======================================
    // 2. VALIDATE RAW BODY
    // ======================================

    if (
      !Buffer.isBuffer(req.body) ||
      req.body.length === 0
    ) {

      res.status(400).json({
        message: "Empty or invalid request body",
      });

      return;
    }

    const lines = req.body
      .toString("utf8")
      .split(/\r?\n/)
      .filter(line => line.trim().length > 0);

    if (lines.length === 0) {

      res.status(400).json({
        message: "No telemetry records found",
      });

      return;
    }

    if (lines.length > 100000) {

      res.status(413).json({
        message: "Too many telemetry records",
      });

      return;
    }

    // ======================================
    // 3. VALIDATE ALL RECORDS
    // ======================================

    
    const records: PM2120Telemetry[] = [];

    const seenRecordIds = new Map<string, string>();

    let duplicateRecordCount = 0;

    for (let i = 0; i < lines.length; i++) {

      let rawData: unknown;

      try {

        rawData = JSON.parse(lines[i]);

      } catch (error) {

        const parseError =
          error instanceof Error
            ? error.message
            : String(error);

        console.error(
          `[PM2120 STORAGE] Invalid JSON at line ${i + 1}`,
          {
            parseError,
            preview: lines[i].slice(0, 250),
          }
        );

        res.status(400).json({
          message: "Invalid JSON at line " + (i + 1),
          parseError,
        });

        return;
      }

      const result =
        pm2120StorageTelemetrySchema.safeParse(rawData);

      if (!result.success) {

        res.status(400).json({
          message: "Invalid telemetry at line " + (i + 1),
          issues: result.error.issues,
        });

        return;
      }

      if (result.data.deviceId !== deviceId) {

        res.status(400).json({
          message: "Device ID mismatch at line " + (i + 1),
        });

        return;
      }

      // ======================================
      // VALIDATE RECORD ID
      // ======================================

      const recordId = result.data.recordId;

      if (
        typeof recordId !== "string" ||
        recordId.trim().length === 0
      ) {

        res.status(400).json({
          message: "Missing recordId at line " + (i + 1),
        });

        return;
      }

      // ======================================
      // REMOVE DUPLICATE RECORDS
      // ======================================

      const serializedRecord =
        JSON.stringify(result.data);

      const existingRecord =
        seenRecordIds.get(recordId);

      if (existingRecord !== undefined) {

        // ID sama tetapi isi berbeda.
        // Jangan menghapus atau menerima data secara diam-diam.

        if (existingRecord !== serializedRecord) {

          res.status(409).json({
            message:
              "Conflicting recordId at line " + (i + 1),

            recordId,
          });

          return;
        }

        duplicateRecordCount++;

        continue;
      }

      seenRecordIds.set(
        recordId,
        serializedRecord
      );

      records.push(result.data);

    }


    // ======================================
    // 4. SAVE ALL RECORDS
    // ======================================

    try {

      await savePM2120TelemetryBatch(records);

      // Event dikirim hanya setelah COMMIT.
      // Event ini untuk memperbarui tabel histori,
      // bukan kartu realtime.

      io.emit("pm2120:history:changed", {

        deviceId,

        count: records.length,

      });

      res.status(200).json({

        status: "BATCH_STORED",

        deviceId,

        count: records.length,

        receivedCount: lines.length,

        uniqueRecordCount: records.length,

        duplicateRecordCount,

      });

      console.log(
        `[PM2120 STORAGE] BULK STORED: ${deviceId}` +
        ` | Received: ${lines.length}` +
        ` | Unique: ${records.length}` +
        ` | Duplicates: ${duplicateRecordCount}`
      );

      console.log(
        `[PM2120 STORAGE] BULK STORED: ${deviceId} | ${records.length} records`
      );

    } catch (error) {

      console.error(
        "[PM2120 STORAGE] MySQL transaction failed:",
        error
      );

      res.status(500).json({

        status: "BATCH_FAILED",

        deviceId,

        message: "Storage transaction failed",

      });

    }

  }
);


// ==========================================================
// VALIDATE WIB DATETIME INPUT
// Format: YYYY-MM-DDTHH:mm:ss
// Tidak melakukan konversi UTC.
// ==========================================================

function parseWibDateTimeInput(
  value: unknown
): string | null {

  if (typeof value !== "string") {
    return null;
  }

  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/
  );

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");

  const leapYear =
    year % 4 === 0 &&
    (year % 100 !== 0 || year % 400 === 0);

  const daysPerMonth = [
    31,
    leapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  if (
    year < 2000 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysPerMonth[month - 1] ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  return (
    `${match[1]}-${match[2]}-${match[3]} ` +
    `${match[4]}:${match[5]}:${String(second).padStart(2, "0")}`
  );

}


// ==========================================
// PM2120 API
// ==========================================

// Semua data terbaru PM2120.
app.get("/api/pm2120", (_req, res) => {

  res.json(getAllPM2120Data());

});


// ==========================================================
// PM2120 ALERT EVENTS API
// ==========================================================

app.get("/api/pm2120/devices", async (_req, res) => {
  try {
    const [storedIds] = await Promise.all([getPM2120DeviceIds()]);
    const liveIds = getAllPM2120Data().map((item) => item.telemetry.deviceId);
    const devices = [...new Set([...storedIds, ...liveIds])].sort();
    res.json({ devices });
  } catch (error) {
    console.error("[API] Failed to discover PM2120 devices:", error);
    res.status(500).json({ message: "Failed to retrieve PM2120 devices" });
  }
});

app.get("/api/pm2120/alerts", async (req, res) => {
  try {
    const rawStatus = typeof req.query.status === "string"
      ? req.query.status
      : "";
    const rawType = typeof req.query.type === "string"
      ? req.query.type
      : "";

    const allowedStatuses = new Set<PM2120AlertEventStatus>([
      "ACTIVE",
      "ACKNOWLEDGED",
      "RESOLVED",
      "INFO",
    ]);
    const allowedTypes = new Set<PM2120AlertEventType>([
      "ALARM",
      "SETTING_CHANGE",
    ]);

    if (rawStatus && rawStatus !== "ALL" && !allowedStatuses.has(rawStatus as PM2120AlertEventStatus)) {
      res.status(400).json({ message: "Invalid alert status filter" });
      return;
    }
    if (rawType && rawType !== "ALL" && !allowedTypes.has(rawType as PM2120AlertEventType)) {
      res.status(400).json({ message: "Invalid alert type filter" });
      return;
    }

    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 20);
    if (
      !Number.isInteger(page) || page < 1 ||
      !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100
    ) {
      res.status(400).json({ message: "Invalid alert pagination" });
      return;
    }

    const rawFrom = typeof req.query.from === "string" ? req.query.from : "";
    const rawTo = typeof req.query.to === "string" ? req.query.to : "";
    const fromWib = rawFrom ? parseWibDateTimeInput(rawFrom) : null;
    const toWib = rawTo ? parseWibDateTimeInput(rawTo) : null;

    if ((rawFrom && !fromWib) || (rawTo && !toWib)) {
      res.status(400).json({ message: "Invalid WIB date/time filter" });
      return;
    }
    if (Boolean(rawFrom) !== Boolean(rawTo)) {
      res.status(400).json({ message: "Both start and end date filters are required" });
      return;
    }
    if (fromWib && toWib && fromWib > toWib) {
      res.status(400).json({ message: "Start date must be before end date" });
      return;
    }

    const deviceId = typeof req.query.deviceId === "string"
      ? req.query.deviceId.trim()
      : "";
    const search = typeof req.query.search === "string"
      ? req.query.search.trim().slice(0, 100)
      : "";

    const filters = {
      deviceId: deviceId || undefined,
      status: rawStatus && rawStatus !== "ALL"
        ? rawStatus as PM2120AlertEventStatus
        : undefined,
      eventType: rawType && rawType !== "ALL"
        ? rawType as PM2120AlertEventType
        : undefined,
      search: search || undefined,
      fromWib: fromWib ?? undefined,
      toWib: toWib ?? undefined,
      page,
      pageSize,
    };

    const [result, summary] = await Promise.all([
      getPM2120AlertEvents(filters),
      getPM2120AlertSummary(deviceId || undefined),
    ]);

    res.json({
      data: result.data,
      summary,
      page,
      pageSize,
      total: result.total,
      totalPages: Math.ceil(result.total / pageSize),
    });
  } catch (error) {
    console.error("[API] Failed to retrieve PM2120 alerts:", error);
    res.status(500).json({ message: "Failed to retrieve PM2120 alert events" });
  }
});

app.post(
  "/api/pm2120/alerts/:eventId/acknowledge",
  requireAuth,
  requireCsrf,
  requireRole("admin", "technician"),
  async (req, res) => {
  try {
    const eventId = Number(req.params.eventId);
    if (!Number.isSafeInteger(eventId) || eventId <= 0) {
      res.status(400).json({ message: "Invalid alert event ID" });
      return;
    }

    const actor = res.locals.authUser as { username: string; displayName: string };
    const acknowledgedBy = actor.displayName || actor.username;

    const event = await acknowledgePM2120AlertEvent(
      eventId,
      acknowledgedBy,
    );

    if (!event) {
      res.status(409).json({
        message: "Alert sudah diakui atau tidak memenuhi syarat untuk diakui.",
      });
      return;
    }

    io.emit("pm2120:alert:changed", event);
    res.json({ message: "Alert acknowledged", event });
  } catch (error) {
    console.error("[API] Failed to acknowledge PM2120 alert:", error);
    res.status(500).json({ message: "Failed to acknowledge alert" });
  }
});


// ==========================================================
// PM2120 ALERT SETTINGS API
// ==========================================================


// ==========================================================
// GET SETTINGS
// ==========================================================

app.get(
  "/api/pm2120/:deviceId/alert-settings",

  async (req, res) => {

    try {

      const deviceId =
        String(req.params.deviceId);

      const saved =
        await getPM2120AlertSettings(deviceId);

      // Resolve L-N limits first so fallback L-L limits can remain
      // mathematically consistent with the existing L-N configuration.
      const voltageMin =
        saved?.voltageMin ??
        env.pm2120VoltageMin ??
        200;

      const voltageMax =
        saved?.voltageMax ??
        env.pm2120VoltageMax ??
        240;

      res.json({

        deviceId,

        // Gunakan database jika sudah tersedia.
        // Jika belum, gunakan konfigurasi lama sebagai fallback.

        voltageMin,

        voltageMax,

        currentMin:
          saved?.currentMin ??
          0,

        currentMax:
          saved?.currentMax ??
          env.pm2120CurrentMax ??
          20,

        voltageLLMin:
          saved?.voltageLLMin ??
          Number((voltageMin * Math.sqrt(3)).toFixed(2)),

        voltageLLMax:
          saved?.voltageLLMax ??
          Number((voltageMax * Math.sqrt(3)).toFixed(2)),

        energyTariffPerKwh:
          saved?.energyTariffPerKwh ?? null,

        truePowerFactorMin:
          saved?.truePowerFactorMin ??
          env.pm2120PowerFactorMin ??
          0.5,

      });

    } catch (error) {

      console.error(
        "[API] Failed to get PM2120 alert settings:",
        error
      );

      res.status(500).json({

        message:
          "Failed to retrieve PM2120 alert settings",

      });

    }

  }

);


// ==========================================================
// UPDATE SETTINGS
// ==========================================================

app.put(
  "/api/pm2120/:deviceId/alert-settings",
  requireAuth,
  requireCsrf,
  requireRole("admin", "technician"),

  async (req, res) => {

    try {

      const deviceId =
        String(req.params.deviceId);

      const body =
        req.body &&
        typeof req.body === "object"
          ? req.body as Record<string, unknown>
          : {};

      const readNumber = (
        key: string
      ): number | null => {

        const value = body[key];

        return (
          typeof value === "number" &&
          Number.isFinite(value)
        )
          ? value
          : null;

      };

      const voltageMin =
        readNumber("voltageMin");

      const voltageMax =
        readNumber("voltageMax");

      const currentMin =
        readNumber("currentMin");

      const currentMax =
        readNumber("currentMax");

      const voltageLLMin =
        readNumber("voltageLLMin");

      const voltageLLMax =
        readNumber("voltageLLMax");

      const energyTariffPerKwh =
        readNumber("energyTariffPerKwh");

      const truePowerFactorMin =
        readNumber("truePowerFactorMin");


      // ======================================
      // REQUIRED FIELD VALIDATION
      // ======================================

      if (

        voltageMin === null ||
        voltageMax === null ||
        voltageLLMin === null ||
        voltageLLMax === null ||
        currentMin === null ||
        currentMax === null ||
        energyTariffPerKwh === null ||
        truePowerFactorMin === null

      ) {

        res.status(400).json({

          message:
            "All PM2120 settings must be valid numbers",

        });

        return;

      }


      // ======================================
      // RANGE VALIDATION
      // ======================================

      if (

        voltageMin <= 0 ||
        voltageMax <= voltageMin

      ) {

        res.status(400).json({

          message:
            "Maximum voltage must be greater than minimum voltage",

        });

        return;

      }

      if (
        voltageLLMin <= 0 ||
        voltageLLMax <= voltageLLMin
      ) {

        res.status(400).json({
          message:
            "Maximum line-to-line voltage must be greater than minimum line-to-line voltage",
        });

        return;

      }

      if (
        currentMin < 0 ||
        currentMax <= 0 ||
        currentMin >= currentMax
      ) {

        res.status(400).json({
          message:
            "Minimum current must be zero or greater and lower than maximum current",
        });

        return;

      }

      if (energyTariffPerKwh < 0) {

        res.status(400).json({

          message:
            "Energy tariff cannot be negative",

        });

        return;

      }

      if (

        truePowerFactorMin <= 0 ||
        truePowerFactorMin > 1

      ) {

        res.status(400).json({

          message:
            "Minimum true power factor must be between 0 and 1",

        });

        return;

      }


      // ======================================
      // SAVE TO MYSQL
      // ======================================

      const settings: PM2120AlertSettingsInput = {

        deviceId,

        voltageMin,

        voltageMax,

        voltageLLMin,

        voltageLLMax,

        currentMin,

        currentMax,

        energyTariffPerKwh,

        truePowerFactorMin,

      };

      const previous = await getPM2120AlertSettings(deviceId);
      const fallbackVoltageMin = env.pm2120VoltageMin ?? 200;
      const fallbackVoltageMax = env.pm2120VoltageMax ?? 240;
      const previousValues = {
        voltageMin: previous?.voltageMin ?? fallbackVoltageMin,
        voltageMax: previous?.voltageMax ?? fallbackVoltageMax,
        voltageLLMin: previous?.voltageLLMin ??
          Number((fallbackVoltageMin * Math.sqrt(3)).toFixed(2)),
        voltageLLMax: previous?.voltageLLMax ??
          Number((fallbackVoltageMax * Math.sqrt(3)).toFixed(2)),
        currentMin: previous?.currentMin ?? 0,
        currentMax: previous?.currentMax ?? env.pm2120CurrentMax ?? 20,
        energyTariffPerKwh: previous?.energyTariffPerKwh ?? null,
        truePowerFactorMin: previous?.truePowerFactorMin ?? env.pm2120PowerFactorMin ?? 0.5,
      };

      const saved =
        await savePM2120AlertSettings(settings);

      const settingChanges = [
        { parameterKey: "voltage_min", parameterLabel: "Minimum Voltage L-N", previousValue: previousValues.voltageMin, newValue: voltageMin, unit: "V" },
        { parameterKey: "voltage_max", parameterLabel: "Maximum Voltage L-N", previousValue: previousValues.voltageMax, newValue: voltageMax, unit: "V" },
        { parameterKey: "voltage_ll_min", parameterLabel: "Minimum Voltage L-L", previousValue: previousValues.voltageLLMin, newValue: voltageLLMin, unit: "V" },
        { parameterKey: "voltage_ll_max", parameterLabel: "Maximum Voltage L-L", previousValue: previousValues.voltageLLMax, newValue: voltageLLMax, unit: "V" },
        { parameterKey: "current_min", parameterLabel: "Minimum Current", previousValue: previousValues.currentMin, newValue: currentMin, unit: "A" },
        { parameterKey: "current_max", parameterLabel: "Maximum Current", previousValue: previousValues.currentMax, newValue: currentMax, unit: "A" },
        { parameterKey: "energy_tariff_per_kwh", parameterLabel: "Tarif Energi PLN", previousValue: previousValues.energyTariffPerKwh, newValue: energyTariffPerKwh, unit: "Rp/kWh" },
        { parameterKey: "true_pf_min", parameterLabel: "Minimum True Power Factor", previousValue: previousValues.truePowerFactorMin, newValue: truePowerFactorMin, unit: "PF" },
      ].filter((change) =>
        change.previousValue === null ||
        Math.abs(change.previousValue - change.newValue) > 0.0000001
      );

      if (settingChanges.length > 0) {
        const actor = res.locals.authUser as {
          username: string;
          displayName: string;
        };
        const changedBy = actor.displayName?.trim()
          ? `${actor.displayName.trim()} (@${actor.username})`
          : actor.username;

        // Use the authenticated session identity; never trust a client-supplied name.
        const events = await recordPM2120AlertSettingChanges(
          deviceId,
          settingChanges,
          getCurrentWIBTimestamp(),
          changedBy,
        );
        for (const event of events) {
          io.emit("pm2120:alert:changed", event);
        }
      }

      // ======================================
      // INVALIDATE TELEGRAM CACHE
      // ======================================

      invalidatePM2120AlertSettingsCache(
        deviceId
      );


      res.json({

        message:
          "PM2120 settings successfully saved",

        settings: saved,

      });

    } catch (error) {

      console.error(
        "[API] Failed to save PM2120 alert settings:",
        error
      );

      res.status(500).json({

        message:
          "Failed to save PM2120 alert settings",

      });

    }

  }

);


// ==========================================================
// PM2120 EXPORT API
// ==========================================================

app.get(
  "/api/pm2120/:deviceId/export",

  async (req, res) => {

    try {

      const deviceId = String(
        req.params.deviceId
      );

      // ======================================
      // 1. VALIDATE WIB PERIOD
      // ======================================

      const fromWib = parseWibDateTimeInput(
        req.query.from
      );

      const toWib = parseWibDateTimeInput(
        req.query.to
      );

      if (!fromWib || !toWib) {

        res.status(400).json({
          message: "Invalid WIB date/time format",
        });

        return;

      }

      if (fromWib > toWib) {

        res.status(400).json({
          message: "Start time must be before end time",
        });

        return;

      }

      // ======================================
      // 2. VALIDATE SELECTED FIELDS
      // ======================================

      const rawFields =
        typeof req.query.fields === "string"
          ? req.query.fields
          : "";

      const requestedFields = rawFields
        .split(",")
        .filter(Boolean);

      const allowedFields = new Set<string>(
        Object.keys(PM2120_EXPORT_FIELD_COLUMNS)
      );

      if (
        requestedFields.length === 0 ||
        requestedFields.some(
          field => !allowedFields.has(field)
        )
      ) {

        res.status(400).json({
          message: "Invalid or empty export fields",
        });

        return;

      }

      const fields = [
        ...new Set(requestedFields),
      ] as PM2120ExportField[];

      // ======================================
      // 3. VALIDATE PAGINATION
      // ======================================

      const page = Number(
        req.query.page ?? 1
      );

      const pageSize = Number(
        req.query.pageSize ?? 5000
      );

      if (
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 5000
      ) {

        res.status(400).json({
          message: "Invalid export pagination",
        });

        return;

      }

      const offset =
        (page - 1) * pageSize;

      // ======================================
      // 4. GET EXPORT DATA
      // ======================================

      const [
        history,
        total,
        baselineEnergyKwh,
      ] = await Promise.all([

        getPM2120ExportHistory(
          deviceId,
          fromWib,
          toWib,
          fields,
          pageSize,
          offset
        ),

        getPM2120ExportHistoryCount(
          deviceId,
          fromWib,
          toWib
        ),

        fields.includes("activeEnergyTotal")
          ? getPM2120EnergyBaseline(
              deviceId,
              fromWib
            )
          : Promise.resolve(null),

      ]);

      res.json({

        deviceId,

        from: fromWib,
        to: toWib,

        page,
        pageSize,

        total,

        totalPages: Math.ceil(
          total / pageSize
        ),

        count: history.length,

        baselineEnergyKwh,

        data: history,

      });

    } catch (error) {

      console.error(
        "[API] PM2120 export failed:",
        error
      );

      res.status(500).json({
        message: "Failed to retrieve PM2120 export data",
      });

    }

  }

);


// Histori PM2120 dari MySQL.

app.get(
  "/api/pm2120/:deviceId/history",
  async (req, res) => {

    try {

      const deviceId = String(req.params.deviceId);

      const page = Number(req.query.page ?? 1);

      const pageSize = Number(
        req.query.pageSize ?? 50
      );

      if (
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 100
      ) {

        res.status(400).json({
          message: "Invalid page or pageSize",
        });

        return;
      }

      const offset = (page - 1) * pageSize;

      const [history, total] = await Promise.all([

        getPM2120History(
          deviceId,
          pageSize,
          offset
        ),

        getPM2120HistoryCount(deviceId),

      ]);

      res.json({

        deviceId,

        page,

        pageSize,

        total,

        totalPages: Math.ceil(
          total / pageSize
        ),

        count: history.length,

        data: history,

      });

    } catch (error) {

      console.error(
        "[API] Failed to get PM2120 history:",
        error
      );

      res.status(500).json({
        message: "Failed to retrieve PM2120 history",
      });

    }

  }
);





// ==========================================================
// PM2120 HISTORICAL TREND API
// Supports quick ranges and custom WIB date/time.
// Chart points are bucket-averaged to keep long ranges efficient.
// ==========================================================

function formatWibSqlDateTime(date: Date): string {
  const wibDate = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const year = wibDate.getUTCFullYear();
  const month = String(wibDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(wibDate.getUTCDate()).padStart(2, "0");
  const hours = String(wibDate.getUTCHours()).padStart(2, "0");
  const minutes = String(wibDate.getUTCMinutes()).padStart(2, "0");
  const seconds = String(wibDate.getUTCSeconds()).padStart(2, "0");

  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

app.get(
  "/api/pm2120/:deviceId/trend",
  async (req, res) => {
    try {
      const deviceId = String(req.params.deviceId);
      const range = typeof req.query.range === "string"
        ? req.query.range
        : "24h";
      const parameter1 = typeof req.query.parameter1 === "string"
        ? req.query.parameter1
        : "";
      const parameter2 = typeof req.query.parameter2 === "string"
        ? req.query.parameter2
        : "";

      const allowedParameters = new Set(
        Object.keys(PM2120_TREND_PARAMETERS),
      );

      if (
        !allowedParameters.has(parameter1) ||
        !allowedParameters.has(parameter2)
      ) {
        res.status(400).json({
          message: "Invalid trend parameter.",
          allowedParameters: [...allowedParameters],
        });
        return;
      }

      const now = new Date();
      const nowWib = formatWibSqlDateTime(now);
      const nowWibMs = Date.parse(`${nowWib.replace(" ", "T")}Z`);

      const rangeDurations: Record<string, number> = {
        "1h": 60 * 60 * 1000,
        "6h": 6 * 60 * 60 * 1000,
        "24h": 24 * 60 * 60 * 1000,
        "7d": 7 * 24 * 60 * 60 * 1000,
        "30d": 30 * 24 * 60 * 60 * 1000,
      };

      let fromWib: string;
      let toWib: string;

      if (range === "custom") {
        const parsedFrom = parseWibDateTimeInput(req.query.from);
        const parsedTo = parseWibDateTimeInput(req.query.to);

        if (!parsedFrom || !parsedTo) {
          res.status(400).json({
            message: "Custom date/time must use YYYY-MM-DDTHH:mm:ss WIB format.",
          });
          return;
        }

        fromWib = parsedFrom;
        toWib = parsedTo;
      } else {
        const duration = rangeDurations[range];

        if (!duration) {
          res.status(400).json({
            message: "Invalid range. Use 1h, 6h, 24h, 7d, 30d, or custom.",
          });
          return;
        }

        toWib = nowWib;
        fromWib = formatWibSqlDateTime(
          new Date(now.getTime() - duration),
        );
      }

      if (fromWib >= toWib) {
        res.status(400).json({
          message: "Start time must be earlier than end time.",
        });
        return;
      }

      if (toWib > nowWib) {
        res.status(400).json({
          message: "End time cannot be in the future (WIB).",
        });
        return;
      }

      // Treat WIB wall-clock values as timezone-naive values for duration
      // arithmetic. The database stores measured_at as WIB DATETIME.
      const fromMs = Date.parse(`${fromWib.replace(" ", "T")}Z`);
      const toMs = Date.parse(`${toWib.replace(" ", "T")}Z`);
      const durationMs = toMs - fromMs;
      const maximumCustomRangeMs = 90 * 24 * 60 * 60 * 1000;

      if (
        !Number.isFinite(durationMs) ||
        durationMs <= 0 ||
        durationMs > maximumCustomRangeMs
      ) {
        res.status(400).json({
          message: "Trend range must be greater than zero and cannot exceed 90 days.",
        });
        return;
      }

      let compareFromWib: string | undefined;
      let compareToWib: string | undefined;

      if (parameter1 === parameter2) {
        if (range === "custom") {
          const parsedCompareFrom = parseWibDateTimeInput(req.query.compareFrom);
          const parsedCompareTo = parseWibDateTimeInput(req.query.compareTo);

          if (!parsedCompareFrom || !parsedCompareTo) {
            res.status(400).json({
              message: "A second start and end date/time are required when comparing the same parameter.",
            });
            return;
          }

          compareFromWib = parsedCompareFrom;
          compareToWib = parsedCompareTo;

          if (compareFromWib >= compareToWib) {
            res.status(400).json({
              message: "Comparison start time must be earlier than comparison end time.",
            });
            return;
          }

          const compareFromMs = Date.parse(
            `${compareFromWib.replace(" ", "T")}Z`,
          );
          const compareToMs = Date.parse(
            `${compareToWib.replace(" ", "T")}Z`,
          );
          const compareDurationMs = compareToMs - compareFromMs;

          if (
            !Number.isFinite(compareDurationMs) ||
            compareDurationMs !== durationMs
          ) {
            res.status(400).json({
              message: "The two comparison periods must have exactly the same duration.",
            });
            return;
          }

          if (compareToMs > nowWibMs) {
            res.status(400).json({
              message: "Comparison end time cannot be in the future (WIB).",
            });
            return;
          }
        } else {
          // For quick ranges, compare the selected period with the
          // immediately preceding period of exactly the same duration.
          compareToWib = fromWib;
          compareFromWib = new Date(fromMs - durationMs)
            .toISOString()
            .slice(0, 19)
            .replace("T", " ");
        }
      }

      // Aim for at most about 1,200 plotted points.
      // Keep a minimum 5-second bucket, matching storage cadence.
      const durationSeconds = durationMs / 1000;
      const bucketSeconds = Math.max(
        5,
        Math.ceil(durationSeconds / 1200 / 5) * 5,
      );

      // Include the complete ending second because storage timestamps
      // may contain milliseconds.
      const queryToWib = `${toWib}.999`;
      const queryCompareToWib = compareToWib
        ? `${compareToWib}.999`
        : undefined;

      const trend = await getPM2120Trend(
        deviceId,
        fromWib,
        queryToWib,
        parameter1 as PM2120TrendParameter,
        parameter2 as PM2120TrendParameter,
        bucketSeconds,
        compareFromWib,
        queryCompareToWib,
      );

      res.setHeader("Cache-Control", "no-store");
      res.json({
        deviceId,
        range,
        from: fromWib.replace(" ", "T"),
        to: toWib.replace(" ", "T"),
        ...(compareFromWib && compareToWib
          ? {
              compareFrom: compareFromWib.replace(" ", "T"),
              compareTo: compareToWib.replace(" ", "T"),
            }
          : {}),
        ...trend,
      });
    } catch (error) {
      console.error("[API] PM2120 historical trend failed:", error);
      res.status(500).json({
        message: "Failed to retrieve PM2120 historical trend.",
      });
    }
  },
);

// ==========================================================
// PM2120 DASHBOARD POWER STATISTICS
// ==========================================================

app.get(
  "/api/pm2120/:deviceId/dashboard-stats",
  async (req, res) => {
    try {
      const deviceId = String(req.params.deviceId);

      const stats = await getPM2120DashboardPowerStats(deviceId);

      res.setHeader("Cache-Control", "no-store");

      res.json({
        deviceId,
        ...stats,
      });
    } catch (error) {
      console.error(
        "[API] Failed to get PM2120 dashboard statistics:",
        error
      );

      res.status(500).json({
        message: "Failed to retrieve PM2120 dashboard statistics",
      });
    }
  }
);


// Data terbaru satu perangkat PM2120.
app.get(
  "/api/pm2120/:deviceId",
  (req, res) => {

    const deviceId = String(req.params.deviceId);

    const data = getPM2120Data(deviceId);

    if (!data) {

      res.status(404).json({
        message: "PM2120 device not found",
      });

      return;
    }

    res.json(data);

  }
);

app.get("/api/power", (_req, res) => {
  res.json(getAllPowerData());
});

app.get(
  "/api/power/:deviceId/history",
  async (req, res) => {
    try {
      const deviceId = String(req.params.deviceId);

      const rawLimit = Number(req.query.limit ?? 100);

      if (
        !Number.isInteger(rawLimit) ||
        rawLimit < 1 ||
        rawLimit > 1000
      ) {
        res.status(400).json({
          message: "limit must be between 1 and 1000",
        });
        return;
      }

      const history = await getPowerHistory(
        deviceId,
        rawLimit
      );

      res.json({
        deviceId,
        count: history.length,
        data: history,
      });
    } catch (error) {
      console.error(
        "[API] Failed to get power history:",
        error
      );

      res.status(500).json({
        message: "Failed to retrieve power history",
      });
    }
  }
);

app.get("/api/power/:deviceId", (req, res) => {
  const deviceId = String(req.params.deviceId);

  const data = getPowerData(deviceId);

  if (!data) {
    res.status(404).json({
      message: "Power device not found",
    });
    return;
  }

  res.json(data);
});

async function startServer() {
  await ensureAuthSchema();
  httpServer.listen(env.port, "0.0.0.0", () => {
    console.log(`[HTTP] Backend running on http://0.0.0.0:${env.port}`);
    console.log(`[HTTP] Local access: http://localhost:${env.port}`);
    console.log(`[HTTP] Network access: ${env.deviceManagementBaseUrl}`);
  });
}

void startServer().catch((error) => {
  console.error("[SYSTEM] Failed to initialize authentication schema:", error);
  process.exit(1);
});

function shutdown() {
  console.log("[SYSTEM] Shutting down...");

  stopTelegramBot();
  mqttClient.end(true);

  io.close();

  httpServer.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);