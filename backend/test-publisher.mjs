import mqtt from "mqtt";

const client = mqtt.connect(
  process.env.MQTT_URL ?? "mqtts://broker.avisha.id",
  {
    username: process.env.MQTT_USERNAME || undefined,
    password: process.env.MQTT_PASSWORD || undefined,
  }
);

client.on("connect", () => {
  console.log("Publisher connected");

  const data = {
    deviceId: "MOTOR-001",
    timestamp: new Date().toISOString(),

    motorState: "RUNNING_DELTA",

    electrical: {
      voltage: {
        rs: 380.5,
        st: 381.2,
        tr: 379.8,
      },

      current: {
        r: 12.5,
        s: 12.3,
        t: 12.7,
      },

      activePower: 7.2,
      powerFactor: 0.86,
      frequency: 50,
    },

    contactors: {
      main: true,
      star: false,
      delta: true,
    },
  };

  const topic = "ipsrs/motor/MOTOR-001/telemetry";

  const payload = JSON.stringify(data);

  // Pengiriman pertama
  client.publish(topic, payload, { qos: 1 }, (error) => {
    if (error) {
      console.error("[TEST] First publish failed:", error);
      client.end();
      return;
    }

    console.log("[TEST] First telemetry published");

    // Pengiriman kedua menggunakan payload identik
    client.publish(topic, payload, { qos: 1 }, (error) => {
      if (error) {
        console.error("[TEST] Duplicate publish failed:", error);
      } else {
        console.log("[TEST] Duplicate telemetry published");
      }

      client.end();
    });
  });
});

client.on("error", (error) => {
  console.error("MQTT error:", error.message);
});