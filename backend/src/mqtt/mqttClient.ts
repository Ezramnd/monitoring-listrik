import mqtt from "mqtt";
import type { Server } from "socket.io";
import { env } from "../config/env.js";
import { motorTelemetrySchema } from "../schemas/motor.schema.js";
import { updateMotorData } from "../services/motorStore.js";
import { setMqttStatus } from "../services/mqttStatusStore.js";
import { validateTelemetry, recordAcceptedTelemetry } from "../services/telemetryValidator.js";
import { processMotorEvents } from "../services/motorEventService.js";
import { powerTelemetrySchema } from "../schemas/power.schema.js";
import { updatePowerData, getPowerData } from "../services/powerStore.js";
import { savePowerTelemetry } from "../repositories/powerRepository.js";
import {
  pm2120TelemetrySchema,
} from "../schemas/pm2120.schema.js";

import {
  updatePM2120Data,
  getPM2120Data,
} from "../services/pm2120Store.js";

import {
  recordRemoteSerialLog,
  updateRemoteSerialDevice,
  getRemoteSerialDevices,
  type RemoteSerialLevel,
} from "../services/remoteSerialStore.js";

import {
  notifyPM2120Telemetry,
} from "../services/telegramService.js";


// ==========================================================
// DEVICE MANAGEMENT STATUS STORE
// ==========================================================

export interface DeviceManagementStatus {

  deviceId: string;

  jobId?: string;

  kind?: string;

  status: string;

  progress?: number;

  message?: string;

  firmwareVersion?: string;

  timestamp?: string | null;

}

const deviceManagementStatuses =
  new Map<string, DeviceManagementStatus>();

export function getDeviceManagementStatus(
  deviceId: string
) {

  return deviceManagementStatuses.get(deviceId) ?? null;

}

// Only recent PM2120 measurements may update the realtime store/dashboard.
// Older messages are still stored in MySQL as historical telemetry.
const PM2120_LIVE_MAX_AGE_MS = 5_000;
const PM2120_FUTURE_TOLERANCE_MS = 5_000;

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
    io.emit("mqtt:status", setMqttStatus("CONNECTED"));
    client.subscribe(env.mqttTopic, { qos: 1 }, (error) => {
      if (error) console.error("[MQTT] Motor subscription failed:", error.message);
      else console.log(`[MQTT] Subscribed to ${env.mqttTopic}`);
    });
    client.subscribe("ipsrs/power/+/telemetry", { qos: 1 }, (error) => {
      if (error) console.error("[MQTT] Power subscription failed:", error.message);
      else console.log("[MQTT] Subscribed to ipsrs/power/+/telemetry");
    });
    client.subscribe(
      env.pm2120MqttTopic,
      { qos: 1 },
      (error) => {

        if (error) {
          console.error(
            "[MQTT] PM2120 subscription failed:",
            error.message
          );
        } else {
          console.log(
            `[MQTT] Subscribed to ${env.pm2120MqttTopic}`
          );
        }

      }
    );

    // ==========================================================
    // REMOTE SERIAL LOG SUBSCRIPTION
    // ==========================================================

    client.subscribe(
      "ipsrs/esp32/+/logs",
      { qos: 0 },
      (error) => {

        if (error) {

          console.error(
            "[MQTT] Remote Serial log subscription failed:",
            error.message
          );

        } else {

          console.log(
            "[MQTT] Subscribed to ipsrs/esp32/+/logs"
          );

        }

      }
    );


    // ==========================================================
    // REMOTE SERIAL DEVICE STATUS SUBSCRIPTION
    // ==========================================================

    client.subscribe(
      "ipsrs/esp32/+/status",
      { qos: 1 },
      (error) => {

        if (error) {

          console.error(
            "[MQTT] Remote Serial status subscription failed:",
            error.message
          );

        } else {

          console.log(
            "[MQTT] Subscribed to ipsrs/esp32/+/status"
          );

        }

      }
    );

    // ==========================================================
    // DEVICE MANAGEMENT STATUS SUBSCRIPTION
    // ==========================================================

    client.subscribe(
      "ipsrs/esp32/+/management/status",
      { qos: 1 },
      (error) => {

        if (error) {

          console.error(
            "[MQTT] Device Management subscription failed:",
            error.message
          );

        } else {

          console.log(
            "[MQTT] Subscribed to ipsrs/esp32/+/management/status"
          );

        }

      }
    );
  });
 
  client.on("message", (topic, payload) => {

    console.log(
      `[MQTT RX] Topic: ${topic} | Bytes: ${payload.length}`
    );
  
    let rawData: unknown;
    try {
      rawData = JSON.parse(payload.toString());
    } catch {
      console.warn("[MQTT] Invalid JSON:", topic);
      return;
    }

    // ==========================================================
    // REMOTE SERIAL LOG HANDLER
    // ==========================================================

    const remoteLogMatch = topic.match(
      /^ipsrs\/esp32\/([^/]+)\/logs$/
    );

    if (remoteLogMatch) {

      const topicDeviceId = remoteLogMatch[1];

      if (
        typeof rawData !== "object" ||
        rawData === null ||
        Array.isArray(rawData)
      ) {
        return;
      }

      const data = rawData as Record<string, unknown>;

      const allowedLevels = [
        "INFO",
        "WARNING",
        "ERROR",
        "DEBUG",
      ];

      if (
        data.deviceId !== topicDeviceId ||
        !allowedLevels.includes(
          String(data.level)
        ) ||
        typeof data.message !== "string"
      ) {

        console.warn(
          "[REMOTE SERIAL] Invalid log payload:",
          topic
        );

        return;
      }

      const log = recordRemoteSerialLog({

        deviceId: topicDeviceId,

        level: data.level as RemoteSerialLevel,

        message: data.message.slice(0, 500),

        timestamp:
          typeof data.timestamp === "string"
            ? data.timestamp
            : undefined,

        uptimeMs:
          typeof data.uptimeMs === "number"
            ? data.uptimeMs
            : undefined,

      });

      // Log hanya dikirim ke browser yang
      // sudah mengautentikasi dan memilih perangkat ini.

      io.to(
        `remote-serial:device:${topicDeviceId}`
      ).emit(
        "esp32:log",
        log
      );

      return;
    }


    // ==========================================================
    // REMOTE SERIAL STATUS HANDLER
    // ==========================================================

    const remoteStatusMatch = topic.match(
      /^ipsrs\/esp32\/([^/]+)\/status$/
    );

    if (remoteStatusMatch) {

      const topicDeviceId = remoteStatusMatch[1];

      if (
        typeof rawData !== "object" ||
        rawData === null ||
        Array.isArray(rawData)
      ) {
        return;
      }

      const data = rawData as Record<string, unknown>;

      if (
        data.deviceId !== topicDeviceId ||
        (
          data.status !== "online" &&
          data.status !== "offline"
        )
      ) {

        console.warn(
          "[REMOTE SERIAL] Invalid device status:",
          topic
        );

        return;
      }

      const device = updateRemoteSerialDevice(
        topicDeviceId,
        data.status,
        typeof data.uptimeMs === "number"
          ? data.uptimeMs
          : undefined
      );

      io.to(
        "remote-serial:authenticated"
      ).emit(
        "remote-serial:devices",
        getRemoteSerialDevices()
      );

      io.to(
        `remote-serial:device:${topicDeviceId}`
      ).emit(
        "esp32:status",
        device
      );

      return;
    }

    // ==========================================================
    // DEVICE MANAGEMENT STATUS HANDLER
    // ==========================================================

    const managementMatch = topic.match(
      /^ipsrs\/esp32\/([^/]+)\/management\/status$/
    );

    if (managementMatch) {

      const topicDeviceId = managementMatch[1];

      if (
        typeof rawData !== "object" ||
        rawData === null ||
        Array.isArray(rawData)
      ) {
        return;
      }

      const data = rawData as Record<string, unknown>;

      if (
        data.deviceId !== topicDeviceId ||
        typeof data.status !== "string"
      ) {

        console.warn(
          "[DEVICE MANAGEMENT] Invalid status:",
          topic
        );

        return;
      }

      const status: DeviceManagementStatus = {

        deviceId: topicDeviceId,

        jobId:
          typeof data.jobId === "string"
            ? data.jobId
            : undefined,

        kind:
          typeof data.kind === "string"
            ? data.kind
            : undefined,

        status: data.status,

        progress:
          typeof data.progress === "number"
            ? data.progress
            : undefined,

        message:
          typeof data.message === "string"
            ? data.message
            : undefined,

        firmwareVersion:
          typeof data.firmwareVersion === "string"
            ? data.firmwareVersion
            : undefined,

        timestamp:
          typeof data.timestamp === "string"
            ? data.timestamp
            : null,

      };

      deviceManagementStatuses.set(
        topicDeviceId,
        status
      );

      io.emit(
        "device-management:status",
        status
      );

      console.log(
        `[DEVICE MANAGEMENT] ${topicDeviceId} | ${status.status}`
      );

      return;
    }

    // ==========================================
    // PM2120 TELEMETRY HANDLER
    // ==========================================

    if (
      /^ipsrs\/pm2120\/[^/]+\/telemetry$/.test(topic)
      
    ) {

      console.log(
        `[PM2120] Topic matched: ${topic}`
      );

      const result =
        pm2120TelemetrySchema.safeParse(rawData);

      if (!result.success) {

        console.warn(
          "[MQTT] Invalid PM2120 telemetry:",
          result.error.issues
        );

        return;
      }

      const data = result.data;


      const missingMeasurements = [

        ["voltage.l1n", data.electrical.voltage.l1n],
        ["voltage.l2n", data.electrical.voltage.l2n],
        ["voltage.l3n", data.electrical.voltage.l3n],

        ["voltage.l12", data.electrical.voltage.l12],
        ["voltage.l23", data.electrical.voltage.l23],
        ["voltage.l31", data.electrical.voltage.l31],

        ["current.l1", data.electrical.current.l1],
        ["current.l2", data.electrical.current.l2],
        ["current.l3", data.electrical.current.l3],
        ["current.neutral", data.electrical.current.neutral],

        ["activePower.l1", data.electrical.activePower.l1],
        ["activePower.l2", data.electrical.activePower.l2],
        ["activePower.l3", data.electrical.activePower.l3],
        ["activePower.total", data.electrical.activePower.total],

        ["activeEnergyTotal", data.electrical.activeEnergyTotal],

        ["frequency", data.electrical.frequency ?? null],

        ["truePowerFactor.l1", data.electrical.truePowerFactor.l1],
        ["truePowerFactor.l2", data.electrical.truePowerFactor.l2],
        ["truePowerFactor.l3", data.electrical.truePowerFactor.l3],
        ["truePowerFactor.total", data.electrical.truePowerFactor.total],

      ].filter(([, value]) => value === null)
        .map(([name]) => name);

      if (missingMeasurements.length > 0) {

        console.warn(
          `[PM2120] Partial telemetry accepted: ${data.deviceId} | ` +
          `Unavailable: ${missingMeasurements.join(", ")}`
        );

      }


      console.log(
        `[PM2120] Valid telemetry: ${data.recordId} | ${data.timestamp}`
      );

      const topicDeviceId = topic.split("/")[2];

      if (data.deviceId !== topicDeviceId) {

        console.warn(
          "[MQTT] PM2120 deviceId mismatch:",
          topic
        );

        return;
      }
      
      // Strict realtime gate:
      // a delayed SD replay must never refresh the live dashboard.
      const timestampMs = Date.parse(data.timestamp);
      const ageMs = Date.now() - timestampMs;

      const isFreshForRealtime =
        Number.isFinite(timestampMs) &&
        ageMs <= PM2120_LIVE_MAX_AGE_MS &&
        ageMs >= -PM2120_FUTURE_TOLERANCE_MS;

      const previous = getPM2120Data(data.deviceId);
      const previousTimestampMs = previous
        ? Date.parse(previous.telemetry.timestamp)
        : Number.NEGATIVE_INFINITY;

      const isNewMeasurement =
        !previous ||
        timestampMs > previousTimestampMs ||
        (
          timestampMs === previousTimestampMs &&
          data.recordId !== previous.telemetry.recordId
        );

      if (isFreshForRealtime && isNewMeasurement) {
        const stored = updatePM2120Data(data);

        // Only fresh measurements are broadcast to realtime clients.
        io.emit("pm2120:update", stored);

        // Only fresh measurements trigger realtime Telegram analysis.
        void notifyPM2120Telemetry(data, (event) => {
          io.emit("pm2120:alert:changed", event);
        });
      } else {
        console.warn(
          `[PM2120] History-only telemetry; not broadcast to dashboard. ` +
          `device=${data.deviceId}, ageMs=${Number.isFinite(ageMs) ? ageMs : "invalid"}, ` +
          `recordId=${data.recordId ?? "NO_RECORD_ID"}`
        );
      }

      return;
    }

    if (/^ipsrs\/power\/[^/]+\/telemetry$/.test(topic)) {
      const result = powerTelemetrySchema.safeParse(rawData);
      if (!result.success) {
        console.warn("[MQTT] Invalid power telemetry:", result.error.issues);
        return;
      }
      const data = result.data;
      if (data.deviceId !== topic.split("/")[2]) {
        console.warn("[MQTT] Power deviceId mismatch");
        return;
      }
      io.emit("power:activity", {
        deviceId: data.deviceId,
      });

      // Perbarui data realtime segera setelah telemetry valid diterima.
      // Penyimpanan MySQL tetap dilakukan secara terpisah.
      const previous = getPowerData(data.deviceId);

      if (
        !previous ||
        Date.parse(data.timestamp) >
          Date.parse(previous.telemetry.timestamp)
      ) {
        const stored = updatePowerData(data);
        io.emit("power:update", stored);
      }

      void (async () => {
        try {
          // ACK only after DB operation succeeds (including an idempotent duplicate).
          await savePowerTelemetry(data);
          if (data.recordId) {
            const ackTopic = `ipsrs/power/${data.deviceId}/ack`;
            const ackPayload = JSON.stringify({
              recordId: data.recordId,
              deviceId: data.deviceId,
              status: "STORED",
            });
            client.publish(ackTopic, ackPayload, { qos: 1, retain: false }, (error) => {
              if (error) console.error("[MQTT] ACK publish failed:", error);
            });
          }
         
          console.log(`[POWER] Stored: ${data.deviceId} | ${data.recordId ?? "LEGACY"}`);
        } catch (error: unknown) {
          console.error("[MySQL] Failed to save power telemetry:", error);
        }
      })();
      return;
    }

    const result = motorTelemetrySchema.safeParse(rawData);
    if (!result.success) {
      console.error("[MQTT] Invalid telemetry:", result.error.flatten());
      return;
    }
    const data = result.data;
    const parts = topic.split("/");
    if (parts.length !== 4 || parts[0] !== "ipsrs" || parts[1] !== "motor" || parts[3] !== "telemetry") {
      console.warn("[MQTT] Unexpected topic:", topic);
      return;
    }
    if (parts[2] !== data.deviceId) {
      console.error(`[MQTT] Device ID mismatch: ${topic}`);
      return;
    }

    console.log("[MQTT] Incoming topic:", topic);
    
    const validation = validateTelemetry(data);
    if (!validation.valid) {
      console.warn(`[MQTT] Telemetry rejected: ${data.deviceId} | ${validation.reason}`);
      return;
    }
    const stored = updateMotorData(data);
    recordAcceptedTelemetry(data);
    const events = processMotorEvents(data);
    io.emit("motor:update", stored);
    for (const event of events) {
      io.emit("motor:event", event);
      console.log(`[EVENT] ${event.deviceId} | ${event.eventType} | ${event.message}`);
    }
  });

  client.on("error", (error) => console.error("[MQTT] Connection error:", error.message));
  client.on("offline", () => {
    console.warn("[MQTT] Broker disconnected");
    io.emit("mqtt:status", setMqttStatus("DISCONNECTED"));
  });
  client.on("reconnect", () => {
    console.log("[MQTT] Reconnecting...");
    io.emit("mqtt:status", setMqttStatus("RECONNECTING"));
  });
  client.on("close", () => {
    console.warn("[MQTT] Connection closed");
    io.emit("mqtt:status", setMqttStatus("DISCONNECTED"));
  });
  return client;
}
