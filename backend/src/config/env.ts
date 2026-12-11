import "dotenv/config";

function optionalNumber(
  value: string | undefined
): number | undefined {
  if (!value || value.trim() === "") {
    return undefined;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? parsed
    : undefined;
}

const authCookieSameSite = (
  process.env.AUTH_COOKIE_SAME_SITE ?? "lax"
).toLowerCase();
const parsedAuthSessionHours = Number(process.env.AUTH_SESSION_HOURS ?? 8);

export const env = {
  authSessionCookieName: process.env.AUTH_SESSION_COOKIE_NAME ?? "ipsrs_session",
  authCsrfCookieName: process.env.AUTH_CSRF_COOKIE_NAME ?? "ipsrs_csrf",
  authSessionHours: Number.isFinite(parsedAuthSessionHours)
    ? Math.floor(Math.min(24, Math.max(1, parsedAuthSessionHours)))
    : 8,
  authCookieSameSite: (["lax", "strict", "none"].includes(authCookieSameSite)
    ? authCookieSameSite
    : "lax") as "lax" | "strict" | "none",
  authCookieSecure:
    process.env.AUTH_COOKIE_SECURE === "true" || process.env.NODE_ENV === "production",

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

  telemetryFutureToleranceMs: Number(
    process.env.TELEMETRY_FUTURE_TOLERANCE_MS ?? 5000
  ),

  telemetryMaxAgeMs: Number(
    process.env.TELEMETRY_MAX_AGE_MS ?? 30000
  ),

  pm2120MqttTopic:
  process.env.PM2120_MQTT_TOPIC ??
  "ipsrs/pm2120/+/telemetry",

    // TELEGRAM
  telegramBotToken:
    process.env.TELEGRAM_BOT_TOKEN ?? "",

  telegramChatId:
    process.env.TELEGRAM_CHAT_ID ?? "",

  // PM2120 ALERT THRESHOLD
  pm2120VoltageMin: optionalNumber(
    process.env.PM2120_VOLTAGE_MIN
  ),

  pm2120VoltageMax: optionalNumber(
    process.env.PM2120_VOLTAGE_MAX
  ),

  pm2120CurrentMax: optionalNumber(
    process.env.PM2120_CURRENT_MAX
  ),

  pm2120PowerFactorMin: optionalNumber(
    process.env.PM2120_POWER_FACTOR_MIN
  ),

  pm2120StorageToken:
    process.env.PM2120_STORAGE_TOKEN ?? "",

  // REMOTE SERIAL AUTHENTICATION

  remoteSerialAccessKey:
  process.env.REMOTE_SERIAL_ACCESS_KEY ?? "",

  remoteSerialTokenSecret:
  process.env.REMOTE_SERIAL_TOKEN_SECRET ?? "",

  // ==========================================
  // DEVICE MANAGEMENT (LAN OTA)
  // ==========================================

  deviceManagementDeviceToken:
    process.env.DEVICE_MANAGEMENT_DEVICE_TOKEN ?? "",

  deviceManagementBaseUrl:
    (
      process.env.DEVICE_MANAGEMENT_BASE_URL ??
      "http://10.82.1.129:3000"
    ).replace(/\/+$/, ""),
};

