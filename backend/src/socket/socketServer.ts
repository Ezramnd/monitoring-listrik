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

import {
  verifyRemoteSerialToken,
  getRemoteSerialTokenExpiry,
} from "../services/remoteSerialAuth.js";

import {
  getRemoteSerialDevices,
  getRemoteSerialDevice,
} from "../services/remoteSerialStore.js";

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

    // ==========================================================
    // REMOTE SERIAL AUTHENTICATION
    // ==========================================================

    socket.on(
      "remote-serial:authenticate",
      (token: unknown) => {

        const expiry =
          getRemoteSerialTokenExpiry(token);

        if (
          !verifyRemoteSerialToken(token) ||
          expiry === null
        ) {

          socket.emit(
            "remote-serial:error",
            {
              message: "Invalid or expired access token",
            }
          );

          return;
        }

        socket.data.remoteSerialToken = token;

        socket.join(
          "remote-serial:authenticated"
        );

        // Hapus timer autentikasi lama jika ada.
        const oldTimer =
          socket.data.remoteSerialExpiryTimer as
            | ReturnType<typeof setTimeout>
            | undefined;

        if (oldTimer) {
          clearTimeout(oldTimer);
        }

        // Lepaskan akses ketika token kedaluwarsa.
        const expiryTimer = setTimeout(() => {

          for (const room of [...socket.rooms]) {

            if (
              room === "remote-serial:authenticated" ||
              room.startsWith("remote-serial:device:")
            ) {

              socket.leave(room);

            }

          }

          socket.data.remoteSerialToken = null;

          socket.emit(
            "remote-serial:expired"
          );

        }, Math.max(0, expiry - Date.now()));

        socket.data.remoteSerialExpiryTimer =
          expiryTimer;

        socket.emit(
          "remote-serial:authenticated",
          {
            devices: getRemoteSerialDevices(),
          }
        );

      }
    );


    // ==========================================================
    // SUBSCRIBE SELECTED ESP32
    // ==========================================================

    socket.on(
      "remote-serial:subscribe",
      (deviceId: unknown) => {

        if (
          !verifyRemoteSerialToken(
            socket.data.remoteSerialToken
          )
        ) {

          socket.emit(
            "remote-serial:error",
            {
              message: "Authentication required",
            }
          );

          return;
        }

        if (
          typeof deviceId !== "string" ||
          !/^[A-Za-z0-9_-]{1,64}$/.test(deviceId)
        ) {

          socket.emit(
            "remote-serial:error",
            {
              message: "Invalid device ID",
            }
          );

          return;
        }

        socket.join(
          `remote-serial:device:${deviceId}`
        );

        const device =
          getRemoteSerialDevice(deviceId);

        if (device) {

          socket.emit(
            "esp32:status",
            device
          );

        }

      }
    );


    // ==========================================================
    // UNSUBSCRIBE DEVICE
    // ==========================================================

    socket.on(
      "remote-serial:unsubscribe",
      (deviceId: unknown) => {

        if (typeof deviceId !== "string") {
          return;
        }

        socket.leave(
          `remote-serial:device:${deviceId}`
        );

      }
    );


    // ==========================================================
    // REMOTE SERIAL LOGOUT
    // ==========================================================

    socket.on(
      "remote-serial:logout",
      () => {

        const timer =
          socket.data.remoteSerialExpiryTimer as
            | ReturnType<typeof setTimeout>
            | undefined;

        if (timer) {
          clearTimeout(timer);
        }

        for (const room of [...socket.rooms]) {

          if (
            room === "remote-serial:authenticated" ||
            room.startsWith("remote-serial:device:")
          ) {

            socket.leave(room);

          }

        }

        socket.data.remoteSerialToken = null;

      }
    );

    socket.on("disconnect", () => {

      const timer =
        socket.data.remoteSerialExpiryTimer as
          | ReturnType<typeof setTimeout>
          | undefined;

      if (timer) {
        clearTimeout(timer);
      }

      console.log(
        `[Socket.IO] Client disconnected: ${socket.id}`
      );
    });
  });

  return io;
}