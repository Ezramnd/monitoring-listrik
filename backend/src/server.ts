import express from "express";
import cors from "cors";

import { createServer } from "node:http";

import { env } from "./config/env.js";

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
  savePM2120TelemetryBatch,
} from "./repositories/pm2120Repository.js";

import {
  pm2120StorageTelemetrySchema,
  type PM2120Telemetry,
} from "./schemas/pm2120.schema.js";

const app = express();

app.use(
  cors({
    origin: env.frontendUrl,
  })
);

app.use(express.json());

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
app.post(
  "/api/remote-serial/access",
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
        message: "Too many failed attempts",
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
        expiresInSeconds: 28800,
      });

    } catch (error) {

      console.error(
        "[REMOTE SERIAL] Authentication error:",
        error
      );

      res.status(500).json({
        message: "Failed to generate access token",
      });

    }

  }
);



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

    for (let i = 0; i < lines.length; i++) {

      let rawData: unknown;

      try {

        rawData = JSON.parse(lines[i]);

      } catch {

        res.status(400).json({
          message: "Invalid JSON at line " + (i + 1),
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

      });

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

// ==========================================
// PM2120 API
// ==========================================

// Semua data terbaru PM2120.
app.get("/api/pm2120", (_req, res) => {

  res.json(getAllPM2120Data());

});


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

httpServer.listen(env.port, "0.0.0.0", () => {
  console.log(
    `[HTTP] Backend running on http://0.0.0.0:${env.port}`
  );

  console.log(
    `[HTTP] Local access: http://10.82.3.98:${env.port}`
  );

  console.log(
    `[HTTP] Network access: http://10.82.3.98:${env.port}`
  );
});

function shutdown() {
  console.log("[SYSTEM] Shutting down...");

  mqttClient.end(true);

  io.close();

  httpServer.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);