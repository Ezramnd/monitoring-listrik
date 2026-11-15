import "dotenv/config";

export const env = {
  port: Number(process.env.PORT ?? 3000),

  frontendUrl:
    process.env.FRONTEND_URL ?? "http://localhost:5173",

  mqttUrl:
    process.env.MQTT_URL ?? "mqtts://broker.avisha.id",

  mqttUsername:
    process.env.MQTT_USERNAME ?? "ipsrs",

  mqttPassword:
    process.env.MQTT_PASSWORD ?? "ipsrspmi",

  mqttTopic:
    process.env.MQTT_TOPIC ?? "ipsrs/motor/+/telemetry",

  telemetryMaxAgeMs: Number(
  process.env.TELEMETRY_MAX_AGE_MS ?? 30000
  ),

  telemetryFutureToleranceMs: Number(
  process.env.TELEMETRY_FUTURE_TOLERANCE_MS ?? 5000
  ),

  pm2120MqttTopic:
  process.env.PM2120_MQTT_TOPIC ??
  "ipsrs/pm2120/+/telemetry",
};