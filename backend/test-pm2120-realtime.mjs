import "dotenv/config";
import mqtt from "mqtt";

const MQTT_URL = process.env.MQTT_URL;
const MQTT_USERNAME = process.env.MQTT_USERNAME;
const MQTT_PASSWORD = process.env.MQTT_PASSWORD;

const DEVICE_ID =
  process.env.PM2120_DEVICE_ID || "PM2120-001";

const TOPIC =
  `ipsrs/pm2120/${DEVICE_ID}/telemetry`;

const ACK_TOPIC =
  `ipsrs/pm2120/${DEVICE_ID}/ack`;

const INTERVAL_MS = Number(
  process.env.PM2120_SIM_INTERVAL_MS || 1000
);

if (!MQTT_URL) {
  throw new Error(
    "MQTT_URL belum dikonfigurasi pada file .env."
  );
}

const client = mqtt.connect(MQTT_URL, {

  username: MQTT_USERNAME || undefined,
  password: MQTT_PASSWORD || undefined,

  clientId: `pm2120-simulator-${process.pid}`,

  reconnectPeriod: 5000,
  connectTimeout: 10000,
  clean: true,

});

let interval = null;
let counter = 0;

let activeEnergyTotal = 1284.672;


// ==========================================
// RANDOM VALUE GENERATOR
// ==========================================

function random(min, max, decimals = 2) {

  return Number(
    (Math.random() * (max - min) + min).toFixed(decimals)
  );

}


// ==========================================
// GENERATE TELEMETRY
// ==========================================

function generateTelemetry() {

  counter++;

  // Voltage phase to neutral.

  const l1n = random(190, 300, 1);
  const l2n = random(190, 300, 1);
  const l3n = random(190, 300, 1);


  // Voltage phase to phase.
  // Approximation: sqrt(3) x phase voltage.

  const l12 = random(
    ((l1n + l2n) / 2) * 1.72,
    ((l1n + l2n) / 2) * 1.74,
    1
  );

  const l23 = random(
    ((l2n + l3n) / 2) * 1.72,
    ((l2n + l3n) / 2) * 1.74,
    1
  );

  const l31 = random(
    ((l3n + l1n) / 2) * 1.72,
    ((l3n + l1n) / 2) * 1.74,
    1
  );


  // Current.

  const current = {

    l1: random(11.5, 13.5, 3),

    l2: random(11.0, 13.0, 3),

    l3: random(11.2, 13.2, 3),

    neutral: random(0.2, 1.5, 3),

  };


  // True Power Factor.

  const truePowerFactor = {

    l1: random(0.93, 0.98, 3),

    l2: random(0.92, 0.98, 3),

    l3: random(0.93, 0.99, 3),

    total: 0,

  };


  // Active Power.

  const activePower = {

    l1: random(2.3, 2.9, 3),

    l2: random(2.2, 2.8, 3),

    l3: random(2.3, 2.9, 3),

    total: 0,

  };


  // Total active power = sum of phase powers.

  activePower.total = Number(

    (
      activePower.l1 +
      activePower.l2 +
      activePower.l3
    ).toFixed(3)

  );


  // Average PF for simulation.

  truePowerFactor.total = Number(

    (
      (
        truePowerFactor.l1 +
        truePowerFactor.l2 +
        truePowerFactor.l3
      ) / 3
    ).toFixed(3)

  );


  // Accumulated energy.
  // kW x hour = kWh.

  activeEnergyTotal +=
    activePower.total *
    (INTERVAL_MS / 3600000);


  // Final payload.

  return {

    recordId:
      `${DEVICE_ID}-${Date.now()}-${counter}`,

    deviceId: DEVICE_ID,

    timestamp: new Date().toISOString(),

    measurementType: "THREE_PHASE",

    electrical: {

      voltage: {
        l1n,
        l2n,
        l3n,
        l12,
        l23,
        l31,
      },

      current,

      activePower,

      activeEnergyTotal: Number(
        activeEnergyTotal.toFixed(5)
      ),

      truePowerFactor,

    },

  };

}


// ==========================================
// PUBLISH TELEMETRY
// ==========================================

function publishTelemetry() {

  if (!client.connected) return;

  const data = generateTelemetry();

  client.publish(

    TOPIC,

    JSON.stringify(data),

    {
      qos: 1,
      retain: false,
    },

    (error) => {

      if (error) {

        console.error(
          "[PM2120 SIM] Publish failed:",
          error.message
        );

        return;
      }

      console.log(

        `[PM2120 SIM] ${data.deviceId} | ` +

        `V L1-N: ${data.electrical.voltage.l1n} V | ` +

        `I L1: ${data.electrical.current.l1} A | ` +

        `P Total: ${data.electrical.activePower.total} kW | ` +

        `Energy: ${data.electrical.activeEnergyTotal} kWh`

      );

    }

  );

}


// ==========================================
// MQTT CONNECTION
// ==========================================

client.on("connect", () => {

  console.log(
    `[MQTT] PM2120 simulator connected: ${MQTT_URL}`
  );

  client.subscribe(
    ACK_TOPIC,
    { qos: 1 },
    (error) => {

      if (error) {

        console.error(
          "[MQTT] ACK subscribe failed:",
          error.message
        );

      }

    }
  );


  if (interval) {
    clearInterval(interval);
  }

  publishTelemetry();

  interval = setInterval(
    publishTelemetry,
    INTERVAL_MS
  );

});


// ==========================================
// RECEIVE ACK FROM BACKEND
// ==========================================

client.on("message", (topic, payload) => {

  if (topic === ACK_TOPIC) {

    try {

      const ack = JSON.parse(
        payload.toString()
      );

      console.log(
        `[MQTT ACK] ${ack.recordId} | ${ack.status}`
      );

    } catch {

      console.warn(
        "[MQTT ACK] Invalid ACK payload"
      );

    }

  }

});


// ==========================================
// CONNECTION EVENTS
// ==========================================

client.on("reconnect", () => {

  console.log(
    "[MQTT] Reconnecting simulator..."
  );

});

client.on("offline", () => {

  console.warn(
    "[MQTT] Simulator offline"
  );

});

client.on("error", (error) => {

  console.error(
    "[MQTT] Simulator error:",
    error.message
  );

});

client.on("close", () => {

  if (interval) {

    clearInterval(interval);

    interval = null;

  }

});


// ==========================================
// GRACEFUL SHUTDOWN
// ==========================================

function shutdown() {

  console.log(
    "\n[PM2120 SIM] Stopping publisher..."
  );

  if (interval) {
    clearInterval(interval);
  }

  client.end(
    false,
    {},
    () => process.exit(0)
  );

}

process.on("SIGINT", shutdown);

process.on("SIGTERM", shutdown);