import mqtt from "mqtt";
import { env } from "../config/env.js";

const DEVICE_ID = "PM2120-001";
const INTERVAL_MS = 5000;

const MQTT_TOPIC =
  `ipsrs/pm2120/${DEVICE_ID}/telemetry`;

const ACK_TOPIC =
  `ipsrs/pm2120/${DEVICE_ID}/ack`;

let counter = 0;
let energy = 63.196;

let timer: ReturnType<typeof setInterval> | undefined;

// Gunakan konfigurasi MQTT yang sama dengan backend.
const client = mqtt.connect(env.mqttUrl, {
  username: env.mqttUsername || undefined,
  password: env.mqttPassword || undefined,
  clientId: `PM2120-SIM-${process.pid}`,
  reconnectPeriod: 5000,
  connectTimeout: 10000,
  clean: true,
});

function publishTelemetry() {
  if (!client.connected) return;

  counter++;

  const t = counter * 0.2;

  // Simulasi tegangan
  const voltage = {
    l1n: 229.5 + Math.sin(t) * 0.5,
    l2n: 226.3 + Math.sin(t + 1) * 0.5,
    l3n: 228.0 + Math.sin(t + 2) * 0.5,
    l12: 394.7,
    l23: 393.3,
    l31: 396.2,
  };

  // Simulasi arus
  const current = {
    l1: 13.0 + Math.sin(t) * 0.15,
    l2: 12.8 + Math.sin(t + 1) * 0.15,
    l3: 12.5 + Math.sin(t + 2) * 0.15,
    neutral: 0.35,
  };

  // Simulasi power factor
  const pf = {
    l1: 0.82,
    l2: 0.81,
    l3: 0.83,
    total: 0.82,
  };

  // Active power dalam kW
  const activePower = {
    l1: Number(
      (voltage.l1n * current.l1 * pf.l1 / 1000).toFixed(4)
    ),
    l2: Number(
      (voltage.l2n * current.l2 * pf.l2 / 1000).toFixed(4)
    ),
    l3: Number(
      (voltage.l3n * current.l3 * pf.l3 / 1000).toFixed(4)
    ),
    total: 0,
  };

  activePower.total = Number(
    (
      activePower.l1 +
      activePower.l2 +
      activePower.l3
    ).toFixed(4)
  );

  energy += activePower.total * INTERVAL_MS / 3600000;

  const timestamp = new Date().toISOString();

  const payload = {
    recordId:
      `SIM-${DEVICE_ID}-${Date.now()}-${counter}`,

    deviceId: DEVICE_ID,

    timestamp,

    measurementType: "THREE_PHASE",

    electrical: {
      voltage,
      current,
      activePower,
      activeEnergyTotal: Number(energy.toFixed(5)),
      truePowerFactor: pf,
    },
  };

  client.publish(
    MQTT_TOPIC,
    JSON.stringify(payload),
    {
      qos: 1,
      retain: false,
    },
    (error) => {
      if (error) {
        console.error("[SIM] Publish failed:", error.message);
        return;
      }

      console.log(
        `[SIM] Sent ${payload.recordId} | ` +
        `L1: ${current.l1.toFixed(2)} A | ` +
        `Power: ${activePower.total.toFixed(3)} kW`
      );
    }
  );
}

// Koneksi MQTT
client.on("connect", () => {
  console.log("[SIM] MQTT Connected");
  console.log("[SIM] Topic:", MQTT_TOPIC);

  client.subscribe(ACK_TOPIC, { qos: 1 }, (error) => {
    if (error) {
      console.error("[SIM] ACK subscription failed:", error.message);
      return;
    }

    console.log("[SIM] Waiting for backend ACK");

    if (!timer) {
      publishTelemetry();

      timer = setInterval(
        publishTelemetry,
        INTERVAL_MS
      );
    }
  });
});

// Menerima ACK dari backend setelah penyimpanan MySQL.
client.on("message", (topic, message) => {
  if (topic !== ACK_TOPIC) return;

  try {
    const ack = JSON.parse(message.toString());

    console.log(
      `[SIM] Backend ACK: ${ack.recordId} | ${ack.status}`
    );
  } catch {
    console.error("[SIM] Invalid ACK");
  }
});

client.on("error", (error) => {
  console.error("[SIM] MQTT Error:", error.message);
});

// Berhenti menggunakan CTRL+C
process.on("SIGINT", () => {
  console.log("\n[SIM] Stopping simulator...");

  if (timer) clearInterval(timer);

  client.end(false, () => {
    process.exit(0);
  });
});
