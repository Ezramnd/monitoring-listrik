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
  });

  client.on("message", (topic, payload) => {
    let rawData: unknown;
    try {
      rawData = JSON.parse(payload.toString());
    } catch {
      console.warn("[MQTT] Invalid JSON:", topic);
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
