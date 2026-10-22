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
    timestamp: new Date().toISOString(),
  });
});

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

httpServer.listen(env.port, () => {
  console.log(
    `[HTTP] Backend running on http://localhost:${env.port}`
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