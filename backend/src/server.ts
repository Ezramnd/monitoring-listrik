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

const httpServer = createServer(app);

const io = createSocketServer(httpServer);

const mqttClient = startMqttClient(io);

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