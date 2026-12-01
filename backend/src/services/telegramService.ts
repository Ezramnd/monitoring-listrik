
import { env } from "../config/env.js";

import {
  getPM2120AlertSettings,
  type PM2120AlertSettings,
} from "../repositories/pm2120Repository.js";

import type {
  PM2120Telemetry,
} from "../schemas/pm2120.schema.js";

// ======================================
// TELEGRAM CONFIGURATION
// ======================================

interface TelegramResponse {
  ok: boolean;
  description?: string;
}

export function isTelegramConfigured(): boolean {
  return Boolean(
    env.telegramBotToken &&
    env.telegramChatId
  );
}

// ======================================
// SEND TELEGRAM MESSAGE
// ======================================

export async function sendTelegramMessage(
  message: string
): Promise<void> {
  if (!isTelegramConfigured()) {
    throw new Error(
      "Telegram token or chat ID is not configured"
    );
  }

  const url =
    `https://api.telegram.org/bot${env.telegramBotToken}/sendMessage`;

  const response = await fetch(url, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
    },

    body: JSON.stringify({
      chat_id: env.telegramChatId,
      text: message,
    }),

    signal: AbortSignal.timeout(10_000),
  });

  const result =
    await response.json() as TelegramResponse;

  if (!response.ok || !result.ok) {
    throw new Error(
      result.description ??
      `Telegram API error: ${response.status}`
    );
  }
}

// ======================================
// ALERT STATE
// ======================================

interface AlertTransition {
  key: string;
  active: boolean;
  message: string;
}

const alertStates = new Map<string, boolean>();


// ==========================================================
// PM2120 ALERT SETTINGS CACHE
// ==========================================================

const ALERT_SETTINGS_CACHE_TTL = 5000;

const alertSettingsCache = new Map<
  string,
  {
    settings: PM2120AlertSettings | null;
    fetchedAt: number;
  }
>();


// ==========================================================
// GET CACHED SETTINGS
// ==========================================================

async function getCachedPM2120AlertSettings(
  deviceId: string
): Promise<PM2120AlertSettings | null> {

  const cached =
    alertSettingsCache.get(deviceId);

  const now = Date.now();

  if (

    cached &&
    now - cached.fetchedAt <
      ALERT_SETTINGS_CACHE_TTL

  ) {

    return cached.settings;

  }

  const settings =
    await getPM2120AlertSettings(deviceId);

  alertSettingsCache.set(deviceId, {

    settings,

    fetchedAt: now,

  });

  return settings;

}


// ==========================================================
// INVALIDATE CACHE AFTER UPDATE
// ==========================================================

export function invalidatePM2120AlertSettingsCache(
  deviceId?: string
): void {

  if (deviceId) {

    alertSettingsCache.delete(deviceId);

    return;

  }

  alertSettingsCache.clear();

}


let notificationQueue: Promise<void> =
  Promise.resolve();

// ======================================
// CHECK ALERT TRANSITION
// ======================================

function addTransition(
  transitions: AlertTransition[],
  key: string,
  active: boolean,
  alarmMessage: string,
  recoveryMessage: string
) {
  const previous =
    alertStates.get(key) ?? false;

  if (previous === active) {
    return;
  }

  transitions.push({
    key,
    active,
    message: active
      ? alarmMessage
      : recoveryMessage,
  });
}

// ======================================
// ANALYZE PM2120 TELEMETRY
// ======================================

async function evaluatePM2120Telemetry(
  data: PM2120Telemetry
): Promise<void> {

  // Ambil konfigurasi alert terbaru dari MySQL.
  const settings =
    await getCachedPM2120AlertSettings(
      data.deviceId
    );

  const {
    voltage,
    current,
    truePowerFactor,
  } = data.electrical;

  const transitions: AlertTransition[] = [];

  // ======================================
  // VOLTAGE ALERT
  // ======================================

  const minVoltage =
    settings?.voltageMin ??
    env.pm2120VoltageMin;

  const maxVoltage =
    settings?.voltageMax ??
    env.pm2120VoltageMax;

  if (
    minVoltage !== undefined &&
    maxVoltage !== undefined &&
    minVoltage < maxVoltage
  ) {
    const phases = [
      ["L1-N", voltage.l1n],
      ["L2-N", voltage.l2n],
      ["L3-N", voltage.l3n],
    ] as const;

    for (const [phase, value] of phases) {

      // Lewati parameter yang tidak tersedia.
      if (value === null || !Number.isFinite(value)) {
        continue;
      }

      const prefix =
        `${data.deviceId}:voltage:${phase}`;

      // LOW VOLTAGE
      const lowKey = `${prefix}:low`;

      const wasLow =
        alertStates.get(lowKey) ?? false;

      const lowActive = wasLow
        ? value < minVoltage + 2
        : value < minVoltage;

      addTransition(
        transitions,
        lowKey,
        lowActive,

        `Tegangan ${phase} RENDAH: ${value.toFixed(1)} V (minimum ${minVoltage} V)`,

        `Tegangan ${phase} kembali normal: ${value.toFixed(1)} V`
      );

      // HIGH VOLTAGE
      const highKey = `${prefix}:high`;

      const wasHigh =
        alertStates.get(highKey) ?? false;

      const highActive = wasHigh
        ? value > maxVoltage - 2
        : value > maxVoltage;

      addTransition(
        transitions,
        highKey,
        highActive,

        `Tegangan ${phase} TERLALU TINGGI: ${value.toFixed(1)} V (maksimum ${maxVoltage} V)`,

        `Tegangan ${phase} kembali normal: ${value.toFixed(1)} V`
      );
    }
  }

  // ======================================
  // CURRENT ALERT
  // ======================================

  const maxCurrent =
    settings?.currentMax ??
    env.pm2120CurrentMax;

  if (
    maxCurrent !== undefined &&
    maxCurrent > 0
  ) {
    const phases = [
      ["L1", current.l1],
      ["L2", current.l2],
      ["L3", current.l3],
    ] as const;

    for (const [phase, value] of phases) {

      // Lewati parameter yang tidak tersedia.
      if (value === null || !Number.isFinite(value)) {
        continue;
      }

      const key =
        `${data.deviceId}:current:${phase}`;
      const wasActive =
        alertStates.get(key) ?? false;

      // Recovery menggunakan margin 5%.
      const active = wasActive
        ? value > maxCurrent * 0.95
        : value > maxCurrent;

      addTransition(
        transitions,
        key,
        active,

        `Arus ${phase} MELEBIHI BATAS: ${value.toFixed(2)} A (maksimum ${maxCurrent} A)`,

        `Arus ${phase} kembali normal: ${value.toFixed(2)} A`
      );
    }
  }

  // ======================================
  // POWER FACTOR ALERT
  // ======================================

  const minPowerFactor =
    settings?.truePowerFactorMin ??
    env.pm2120PowerFactorMin;
    
  if (
    minPowerFactor !== undefined &&
    minPowerFactor > 0 &&
    minPowerFactor <= 1 &&
    truePowerFactor.total !== null &&
    Number.isFinite(truePowerFactor.total)
  ) {
    const value =
      Math.abs(truePowerFactor.total);

    const key =
      `${data.deviceId}:power-factor`;

    const wasActive =
      alertStates.get(key) ?? false;

    // Recovery menggunakan margin 0.02.
    const active = wasActive
      ? value < minPowerFactor + 0.02
      : value < minPowerFactor;

    addTransition(
      transitions,
      key,
      active,

      `POWER FACTOR RENDAH: ${value.toFixed(3)} (minimum ${minPowerFactor})`,

      `Power factor kembali normal: ${value.toFixed(3)}`
    );
  }

  // ======================================
  // SEND ONLY WHEN STATUS CHANGES
  // ======================================

  if (transitions.length === 0) {
    return;
  }

  const timestamp = new Date(
    data.timestamp
  ).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
  });

  const message = [
    "⚡ MONITORING LISTRIK PM2120",
    "",
    `Perangkat: ${data.deviceId}`,
    `Waktu: ${timestamp}`,
    "",
    ...transitions.map((item) =>
      `${item.active ? "🚨 ALARM" : "✅ NORMAL"}\n${item.message}`
    ),
  ].join("\n");

  // Update alert state hanya setelah pesan
  // berhasil dikirim ke Telegram.
  await sendTelegramMessage(message);

  for (const item of transitions) {
    alertStates.set(
      item.key,
      item.active
    );
  }

}

// ======================================
// PUBLIC TELEMETRY NOTIFICATION
// ======================================

export function notifyPM2120Telemetry(
  data: PM2120Telemetry
): Promise<void> {

  if (!isTelegramConfigured()) {
    return Promise.resolve();
  }

  // Antrekan notifikasi agar proses pengiriman
  // tidak saling mendahului.
  notificationQueue = notificationQueue
    .then(() => evaluatePM2120Telemetry(data))
    .catch((error: unknown) => {
      console.error(
        "[Telegram] Notification failed:",
        error
      );
    });

  return notificationQueue;
}
