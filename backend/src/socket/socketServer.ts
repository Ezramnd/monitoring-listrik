import type { Server as HTTPServer } from "node:http";

import { Server } from "socket.io";

import { env } from "../config/env.js";

import {
  getAllMotorData,
} from "../services/motorStore.js";

import {
  getMqttStatus,
} from "../services/mqttStatusStore.js";

import {
  getMotorEvents,
} from "../services/motorEventStore.js";

import {
  getAllPowerData,
} from "../services/powerStore.js";

import {
  getAllPM2120Data,
} from "../services/pm2120Store.js";

export function createSocketServer(httpServer: HTTPServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.frontendUrl,
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    console.log(
      `[Socket.IO] Client connected: ${socket.id}`
    );

    socket.emit(
      "motor:initial",
      getAllMotorData()
    );

    socket.emit("mqtt:status", getMqttStatus());

    socket.emit("motor:events:initial", getMotorEvents());

    socket.emit(
      "power:initial",
      getAllPowerData()
    );

    socket.emit(
      "pm2120:initial",
      getAllPM2120Data()
    );

    socket.on("disconnect", () => {
      console.log(
        `[Socket.IO] Client disconnected: ${socket.id}`
      );
    });
  });

  return io;
}