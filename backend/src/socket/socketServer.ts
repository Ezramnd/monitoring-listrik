import type { Server as HTTPServer } from "node:http";

import { Server } from "socket.io";

import { env } from "../config/env.js";

import {
  getAllMotorData,
} from "../services/motorStore.js";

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

    socket.on("disconnect", () => {
      console.log(
        `[Socket.IO] Client disconnected: ${socket.id}`
      );
    });
  });

  return io;
}