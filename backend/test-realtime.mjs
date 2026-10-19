import "dotenv/config";
import mqtt from "mqtt";

const MQTT_URL = process.env.MQTT_URL;
const MQTT_USERNAME = process.env.MQTT_USERNAME;
const MQTT_PASSWORD = process.env.MQTT_PASSWORD;

const DEVICE_ID = "MOTOR-001";
const TOPIC = `ipsrs/motor/${DEVICE_ID}/telemetry`;

if (!MQTT_URL) {
  throw new Error("MQTT_URL belum dikonfigurasi.");
}

const client = mqtt.connect(MQTT_URL, {
  username: MQTT_USERNAME || undefined,
  password: MQTT_PASSWORD || undefined,
  reconnectPeriod: 5000,
  connectTimeout: 10000,
});

let interval = null;
let counter = 0;

function random(min, max) {
  return Number(
    (Math.random() * (max - min) + min).toFixed(2)
  );
}

function generateTelemetry() {
  counter++;

  let motorState = "RUNNING_DELTA";

  let contactors = {
    main: true,
    star: false,
    delta: true,
  };

  // Simulasi urutan starting Star–Delta
  const cycle = counter % 30;

  if (cycle >= 0 && cycle < 5) {
    motorState = "OFF";

    contactors = {
      main: false,
      star: false,
      delta: false,
    };
  } else if (cycle >= 5 && cycle < 10) {
    motorState = "STARTING_STAR";

    contactors = {
      main: true,
      star: true,
      delta: false,
    };
  } else if (cycle >= 10 && cycle < 12) {
    motorState = "TRANSITION";

    contactors = {
      main: true,
      star: false,
      delta: false,
    };
  }

  const running = motorState !== "OFF";

  const current = running
    ? {
        r: random(11.5, 13.5),
        s: random(11.5, 13.5),
        t: random(11.5, 13.5),
      }
    : {
        r: 0,
        s: 0,
        t: 0,
      };

  return {
    deviceId: DEVICE_ID,
    timestamp: new Date().toISOString(),
    motorState,

    electrical: {
      voltage: {
        rs: random(378, 383),
        st: random(378, 383),
        tr: random(378, 383),
      },

      current,

      activePower: running
        ? random(6.5, 7.5)
        : 0,

      powerFactor: running ? 0.86 : 0,
      frequency: 50,
    },

    contactors,
  };
}

function publishTelemetry() {
  if (!client.connected) {
    return;
  }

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
        console.error("[MQTT] Publish failed:", error);
        return;
      }

      console.log(
        `[MQTT] ${data.motorState} | ` +
        `Power: ${data.electrical.activePower} kW`
      );
    }
  );
}

client.on("connect", () => {
  console.log("[MQTT] Publisher connected");

  if (interval) {
    clearInterval(interval);
  }

  publishTelemetry();

  interval = setInterval(publishTelemetry, 1000);
});

client.on("close", () => {
  if (interval) {
    clearInterval(interval);
    interval = null;
  }
});

client.on("error", (error) => {
  console.error("[MQTT] Error:", error.message);
});

process.on("SIGINT", () => {
  if (interval) {
    clearInterval(interval);
  }

  client.end();
  process.exit(0);
});