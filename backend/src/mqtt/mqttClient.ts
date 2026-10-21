import mqtt from "mqtt";

import type { Server } from "socket.io";

import { env } from "../config/env.js";

import {
  motorTelemetrySchema,
} from "../schemas/motor.schema.js";

import {
  updateMotorData,
} from "../services/motorStore.js";

import {
  setMqttStatus,
} from "../services/mqttStatusStore.js";

import {
  validateTelemetry,
  recordAcceptedTelemetry,
} from "../services/telemetryValidator.js";

import {
  processMotorEvents,
} from "../services/motorEventService.js";

import {
  powerTelemetrySchema,
} from "../schemas/power.schema.js";

import {
  updatePowerData,
} from "../services/powerStore.js";

import {
  savePowerTelemetry,
} from "../repositories/powerRepository.js";

export function startMqttClient(io: Server) {
  const client = mqtt.connect(env.mqttUrl, {
    username: env.mqttUsername || undefined,
    password: env.mqttPassword || undefined,

    clientId: `motor-monitoring-backend-${process.pid}`,

    reconnectPeriod: 5000,
    connectTimeout: 10000,
    clean: true,
  });

  client.on("connect", () => {
    console.log("[MQTT] Connected to broker");

    const status = setMqttStatus("CONNECTED");

    io.emit("mqtt:status", status);

    client.subscribe(
      env.mqttTopic,
      { qos: 1 },
      (error) => {
        if (error) {
          console.error(
            "[MQTT] Subscription failed:",
            error.message
          );
          return;
        }

        console.log(
          `[MQTT] Subscribed to ${env.mqttTopic}`
        );
      }
    );

    client.subscribe(
      "ipsrs/power/+/telemetry",
      (error) => {
        if (error) {
          console.error(
            "[MQTT] Power subscription failed:",
            error.message
          );
        } else {
          console.log(
            "[MQTT] Subscribed to ipsrs/power/+/telemetry"
          );
        }
      }
    );
  });

  client.on("message", (topic, payload) => {
    try {
      const rawData = JSON.parse(payload.toString());

      if (
        /^ipsrs\/power\/[^/]+\/telemetry$/.test(topic)
      ) {
        let parsed: unknown;

        try {
          parsed = JSON.parse(payload.toString());
        } catch {
          console.warn("[MQTT] Invalid power JSON");
          return;
        }

        const result = powerTelemetrySchema.safeParse(parsed);

        if (!result.success) {
          console.warn(
            "[MQTT] Invalid power telemetry:",
            result.error.issues
          );
          return;
        }

        const data = result.data;

        const topicDeviceId = topic.split("/")[2];

        if (data.deviceId !== topicDeviceId) {
          console.warn(
            "[MQTT] Power deviceId mismatch"
          );
          return;
        }

        const stored = updatePowerData(data);

        io.emit("power:update", stored);

        void savePowerTelemetry(data).catch((error: unknown) => {
          console.error(
            "[MySQL] Failed to save power telemetry:",
            error
          );
        });

        console.log(
          `[POWER] ${data.deviceId} | ` +
          `${data.electrical.voltage} V | ` +
          `${data.electrical.current} A | ` +
          `${data.electrical.activePower} W`
        );

        return;
      }

      const result = motorTelemetrySchema.safeParse(rawData);

      if (!result.success) {
        console.error(
          "[MQTT] Invalid telemetry:",
          result.error.flatten()
        );
        return;
      }

      const data = result.data;

      // Pastikan deviceId sesuai topik MQTT.
      const topicParts = topic.split("/");

      if (
        topicParts.length !== 4 ||
        topicParts[0] !== "ipsrs" ||
        topicParts[1] !== "motor" ||
        topicParts[3] !== "telemetry"
      ) {
        console.warn("[MQTT] Unexpected topic:", topic);
        return;
      }

      const topicDeviceId = topicParts[2];

      if (topicDeviceId !== data.deviceId) {
        console.error(
          `[MQTT] Device ID mismatch: ${topic}`
        );
        return;
      }

      const validation = validateTelemetry(data);

      if (!validation.valid) {
        console.warn(
          `[MQTT] Telemetry rejected: ${data.deviceId} | ${validation.reason}`
        );

        return;
      }

      // Simpan telemetry terbaru
      const stored = updateMotorData(data);

      // Catat telemetry yang sudah diterima
      recordAcceptedTelemetry(data);

      // Deteksi perubahan status motor dan kontaktor
      const events = processMotorEvents(data);

      // Kirim telemetry ke frontend
      io.emit("motor:update", stored);

      // Kirim event ke frontend
      for (const event of events) {
        io.emit("motor:event", event);

        console.log(
          `[EVENT] ${event.deviceId} | ${event.eventType} | ${event.message}`
        );
      }

    } catch (error) {
      console.error(
        "[MQTT] Failed to process message:",
        error
      );
    }
  });

  client.on("error", (error) => {
    console.error(
      "[MQTT] Connection error:",
      error.message
    );
  });

  client.on("offline", () => {
    console.warn("[MQTT] Broker disconnected");

    const status = setMqttStatus("DISCONNECTED");

    io.emit("mqtt:status", status);
  });

  client.on("reconnect", () => {
    console.log("[MQTT] Reconnecting...");

    const status = setMqttStatus("RECONNECTING");

    io.emit("mqtt:status", status);
  });

  client.on("close", () => {
    console.warn("[MQTT] Connection closed");

    const status = setMqttStatus("DISCONNECTED");

    io.emit("mqtt:status", status);
  });

  return client;
}