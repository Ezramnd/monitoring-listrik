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
};