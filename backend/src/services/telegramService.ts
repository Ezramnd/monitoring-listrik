import { env } from "../config/env.js";

import {
  ensureTelegramBotSettingsTable,
  getPM2120AlertSettings,
  getPM2120DashboardPowerStats,
  getPM2120DeviceIds,
  getPM2120EnergySummary,
  getTelegramBotSettings,
  markTelegramDailyReportSent,
  saveTelegramBotSettings,
  getOpenPM2120AlertEvents,
  recordPM2120AlertTransition,
  type PM2120AlertEvent,
  type PM2120AlertSettings,
  type TelegramBotSettings,
} from "../repositories/pm2120Repository.js";

import type {
  PM2120Telemetry,
} from "../schemas/pm2120.schema.js";

import {
  getAllPM2120Data,
  getCurrentWIBTimestamp,
  type StoredPM2120Data,
} from "./pm2120Store.js";

import { getMqttStatus } from "./mqttStatusStore.js";

// ==========================================================
// TELEGRAM API
// ==========================================================

interface TelegramApiEnvelope<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    text?: string;
    chat: { id: number | string };
    from?: { id: number; first_name?: string; username?: string };
  };
}

interface TelegramCommand {
  command: string;
  description: string;
}

export function isTelegramConfigured(): boolean {
  return Boolean(env.telegramBotToken && env.telegramChatId);
}

function telegramApiUrl(method: string): string {
  return `https://api.telegram.org/bot${env.telegramBotToken}/${method}`;
}

async function telegramApiRequest<T>(
  method: string,
  payload?: Record<string, unknown>,
  timeoutMs = 10_000,
): Promise<T> {
  if (!isTelegramConfigured()) {
    throw new Error("Telegram token atau chat ID belum dikonfigurasi");
  }

  const response = await fetch(telegramApiUrl(method), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload ?? {}),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const result = await response.json() as TelegramApiEnvelope<T>;
  if (!response.ok || !result.ok) {
    throw new Error(result.description ?? `Telegram API error: ${response.status}`);
  }

  return result.result as T;
}

function splitTelegramText(message: string, maxLength = 3900): string[] {
  if (message.length <= maxLength) return [message];

  const chunks: string[] = [];
  let current = "";

  for (const line of message.split("\n")) {
    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length <= maxLength) {
      current = candidate;
      continue;
    }

    if (current) chunks.push(current);
    if (line.length <= maxLength) {
      current = line;
      continue;
    }

    for (let index = 0; index < line.length; index += maxLength) {
      chunks.push(line.slice(index, index + maxLength));
    }
    current = "";
  }

  if (current) chunks.push(current);
  return chunks;
}

export async function sendTelegramMessage(message: string): Promise<void> {
  for (const chunk of splitTelegramText(message)) {
    await telegramApiRequest("sendMessage", {
      chat_id: env.telegramChatId,
      text: chunk,
      disable_web_page_preview: true,
    });
  }
}

// ==========================================================
// PM2120 ALERT ENGINE
// Alarm lifecycle is persisted to MySQL independently of Telegram.
// Telegram is an optional delivery channel, not a prerequisite for
// recording alarms in the Alerts page.
// ==========================================================

interface AlertTransition {
  key: string;
  active: boolean;
  message: string;
  parameterKey: string;
  parameterLabel: string;
  phaseLabel: string;
  condition: "LOW" | "HIGH";
  actualValue: number;
  thresholdValue: number;
  unit: string;
}

const alertStates = new Map<string, boolean>();
const initializedAlertDevices = new Set<string>();
const ALERT_SETTINGS_CACHE_TTL = 5000;
const alertSettingsCache = new Map<
  string,
  { settings: PM2120AlertSettings | null; fetchedAt: number }
>();

async function ensureDeviceAlertStateLoaded(deviceId: string): Promise<void> {
  if (initializedAlertDevices.has(deviceId)) return;

  const openEvents = await getOpenPM2120AlertEvents(deviceId);
  for (const event of openEvents) {
    alertStates.set(event.alertKey, true);
  }
  initializedAlertDevices.add(deviceId);
}

async function getCachedPM2120AlertSettings(
  deviceId: string,
): Promise<PM2120AlertSettings | null> {
  const cached = alertSettingsCache.get(deviceId);
  const now = Date.now();

  if (cached && now - cached.fetchedAt < ALERT_SETTINGS_CACHE_TTL) {
    return cached.settings;
  }

  const settings = await getPM2120AlertSettings(deviceId);
  alertSettingsCache.set(deviceId, { settings, fetchedAt: now });
  return settings;
}

export function invalidatePM2120AlertSettingsCache(deviceId?: string): void {
  if (deviceId) {
    alertSettingsCache.delete(deviceId);
    return;
  }
  alertSettingsCache.clear();
}

let notificationQueue: Promise<void> = Promise.resolve();

function addTransition(
  transitions: AlertTransition[],
  key: string,
  active: boolean,
  alarmMessage: string,
  recoveryMessage: string,
  details: Omit<AlertTransition, "key" | "active" | "message">,
): void {
  const previous = alertStates.get(key) ?? false;
  if (previous === active) return;

  transitions.push({
    key,
    active,
    message: active ? alarmMessage : recoveryMessage,
    ...details,
  });
}

async function evaluatePM2120Telemetry(
  data: PM2120Telemetry,
  onAlertEvent?: (event: PM2120AlertEvent) => void,
): Promise<void> {
  await ensureDeviceAlertStateLoaded(data.deviceId);

  const settings = await getCachedPM2120AlertSettings(data.deviceId);
  const { voltage, current, truePowerFactor } = data.electrical;
  const transitions: AlertTransition[] = [];

  const minVoltage = settings?.voltageMin ?? env.pm2120VoltageMin;
  const maxVoltage = settings?.voltageMax ?? env.pm2120VoltageMax;

  if (minVoltage !== undefined && maxVoltage !== undefined && minVoltage < maxVoltage) {
    const phases = [
      ["L1-N", voltage.l1n],
      ["L2-N", voltage.l2n],
      ["L3-N", voltage.l3n],
    ] as const;

    for (const [phase, value] of phases) {
      if (value === null || !Number.isFinite(value)) continue;

      const prefix = `${data.deviceId}:voltage:${phase}`;
      const lowKey = `${prefix}:low`;
      const wasLow = alertStates.get(lowKey) ?? false;
      const lowActive = wasLow ? value < minVoltage + 2 : value < minVoltage;
      addTransition(
        transitions,
        lowKey,
        lowActive,
        `Tegangan ${phase} RENDAH: ${value.toFixed(1)} V (minimum ${minVoltage} V)`,
        `Tegangan ${phase} kembali normal: ${value.toFixed(1)} V`,
        {
          parameterKey: "voltage_ln",
          parameterLabel: "Voltage L-N",
          phaseLabel: phase,
          condition: "LOW",
          actualValue: value,
          thresholdValue: minVoltage,
          unit: "V",
        },
      );

      const highKey = `${prefix}:high`;
      const wasHigh = alertStates.get(highKey) ?? false;
      const highActive = wasHigh ? value > maxVoltage - 2 : value > maxVoltage;
      addTransition(
        transitions,
        highKey,
        highActive,
        `Tegangan ${phase} TERLALU TINGGI: ${value.toFixed(1)} V (maksimum ${maxVoltage} V)`,
        `Tegangan ${phase} kembali normal: ${value.toFixed(1)} V`,
        {
          parameterKey: "voltage_ln",
          parameterLabel: "Voltage L-N",
          phaseLabel: phase,
          condition: "HIGH",
          actualValue: value,
          thresholdValue: maxVoltage,
          unit: "V",
        },
      );
    }
  }

  const maxCurrent = settings?.currentMax ?? env.pm2120CurrentMax;
  if (maxCurrent !== undefined && maxCurrent > 0) {
    const phases = [
      ["L1", current.l1],
      ["L2", current.l2],
      ["L3", current.l3],
    ] as const;

    for (const [phase, value] of phases) {
      if (value === null || !Number.isFinite(value)) continue;

      const key = `${data.deviceId}:current:${phase}`;
      const wasActive = alertStates.get(key) ?? false;
      const active = wasActive ? value > maxCurrent * 0.95 : value > maxCurrent;
      addTransition(
        transitions,
        key,
        active,
        `Arus ${phase} MELEBIHI BATAS: ${value.toFixed(2)} A (maksimum ${maxCurrent} A)`,
        `Arus ${phase} kembali normal: ${value.toFixed(2)} A`,
        {
          parameterKey: "current",
          parameterLabel: "Current",
          phaseLabel: phase,
          condition: "HIGH",
          actualValue: value,
          thresholdValue: maxCurrent,
          unit: "A",
        },
      );
    }
  }

  const minPowerFactor = settings?.truePowerFactorMin ?? env.pm2120PowerFactorMin;
  if (
    minPowerFactor !== undefined &&
    minPowerFactor > 0 &&
    minPowerFactor <= 1 &&
    truePowerFactor.total !== null &&
    Number.isFinite(truePowerFactor.total)
  ) {
    const value = Math.abs(truePowerFactor.total);
    const key = `${data.deviceId}:power-factor`;
    const wasActive = alertStates.get(key) ?? false;
    const active = wasActive ? value < minPowerFactor + 0.02 : value < minPowerFactor;
    addTransition(
      transitions,
      key,
      active,
      `POWER FACTOR RENDAH: ${value.toFixed(3)} (minimum ${minPowerFactor})`,
      `Power factor kembali normal: ${value.toFixed(3)}`,
      {
        parameterKey: "true_power_factor",
        parameterLabel: "True Power Factor",
        phaseLabel: "Total",
        condition: "LOW",
        actualValue: value,
        thresholdValue: minPowerFactor,
        unit: "PF",
      },
    );
  }

  if (transitions.length === 0) return;

  const timestamp = data.timestamp;
  const persistedEvents: PM2120AlertEvent[] = [];

  for (const item of transitions) {
    const event = await recordPM2120AlertTransition({
      deviceId: data.deviceId,
      alertKey: item.key,
      parameterKey: item.parameterKey,
      parameterLabel: item.parameterLabel,
      phaseLabel: item.phaseLabel,
      condition: item.condition,
      actualValue: item.actualValue,
      thresholdValue: item.thresholdValue,
      unit: item.unit,
      message: item.message,
      active: item.active,
      timestamp,
    });

    // Update memory only after MySQL has accepted the transition.
    alertStates.set(item.key, item.active);

    if (event) {
      persistedEvents.push(event);
      onAlertEvent?.(event);
    }
  }

  const message = [
    "⚡ MONITORING LISTRIK PM2120",
    "",
    `Perangkat: ${data.deviceId}`,
    `Waktu: ${formatWibTimestamp(data.timestamp)}`,
    "",
    ...transitions.map((item) =>
      `${item.active ? "🚨 ALARM" : "✅ NORMAL"}\n${item.message}`
    ),
  ].join("\n");

  if (isTelegramConfigured()) {
    try {
      await sendTelegramMessage(message);
    } catch (error) {
      console.error("[Telegram] Alert delivery failed:", error);
    }
  }

  if (persistedEvents.length > 0) {
    console.log(
      `[PM2120 ALERT] ${data.deviceId} | ${persistedEvents.length} event transition(s) stored`,
    );
  }
}

export function notifyPM2120Telemetry(
  data: PM2120Telemetry,
  onAlertEvent?: (event: PM2120AlertEvent) => void,
): Promise<void> {
  notificationQueue = notificationQueue
    .then(() => evaluatePM2120Telemetry(data, onAlertEvent))
    .catch((error: unknown) => {
      console.error("[PM2120 ALERT] Evaluation/persistence failed:", error);
    });

  return notificationQueue;
}

// ==========================================================
// TELEGRAM COMMANDS AND SCHEDULERS
// ==========================================================

const AUTO_DATA_MIN_SECONDS = 5;
const AUTO_DATA_MAX_SECONDS = 3600;
const DAILY_REPORT_CHECK_MS = 15_000;
const TELEGRAM_POLL_TIMEOUT_SECONDS = 25;

let telegramRunning = false;
let pollingController: AbortController | null = null;
let pollingPromise: Promise<void> | null = null;
let autoDataTimer: ReturnType<typeof setTimeout> | null = null;
let dailyReportTimer: ReturnType<typeof setInterval> | null = null;
let dailyReportInProgress = false;
let botSettings: TelegramBotSettings | null = null;
let telegramUpdateOffset = 0;

const TELEGRAM_COMMANDS: TelegramCommand[] = [
  { command: "help", description: "Daftar command monitoring listrik" },
  { command: "data", description: "Data listrik realtime [deviceId]" },
  { command: "status", description: "Status backend, MQTT, dan perangkat" },
  { command: "autodata", description: "Kirim data otomatis: /autodata 30 [deviceId]" },
  { command: "stopdata", description: "Hentikan pengiriman data otomatis" },
  { command: "biaya", description: "Estimasi biaya: /biaya [hariini|YYYY-MM-DD|mulai selesai]" },
  { command: "energi", description: "Energi kumulatif dan konsumsi tersimpan" },
  { command: "tarif", description: "Lihat tarif PLN per perangkat" },
  { command: "report", description: "Laporan energi dan daya hari ini" },
  { command: "dailyreport", description: "Aktif/nonaktif laporan harian 23.59 WIB" },
  { command: "peak", description: "Daya rata-rata dan puncak" },
  { command: "voltage", description: "Tegangan setiap fase" },
  { command: "current", description: "Arus setiap fase" },
  { command: "power", description: "Daya aktif setiap fase" },
  { command: "pf", description: "Power factor setiap fase" },
  { command: "frequency", description: "Frekuensi listrik" },
  { command: "alert", description: "Batas parameter dan tarif perangkat" },
  { command: "alerts", description: "Alarm aktif saat ini" },
  { command: "device", description: "Daftar perangkat PM2120" },
  { command: "mqtt", description: "Status koneksi MQTT" },
  { command: "test", description: "Uji pengiriman Telegram" },
  { command: "uptime", description: "Lama backend berjalan" },
];

function numberText(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(value);
}

function currencyText(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatWibTimestamp(value: string | null | undefined): string {
  if (!value) return "—";
  const normalized = value.includes("T") || value.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(value)
    ? value
    : `${value.replace(" ", "T")}+07:00`;
  const date = new Date(normalized);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
}

function getTodayWib(): string {
  return getCurrentWIBTimestamp().slice(0, 10);
}

function getWibSqlNow(): string {
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  const hour = String(shifted.getUTCHours()).padStart(2, "0");
  const minute = String(shifted.getUTCMinutes()).padStart(2, "0");
  const second = String(shifted.getUTCSeconds()).padStart(2, "0");
  const millisecond = String(shifted.getUTCMilliseconds()).padStart(3, "0");
  return `${year}-${month}-${day} ${hour}:${minute}:${second}.${millisecond}`;
}

function nextDate(dateOnly: string): string {
  const date = new Date(`${dateOnly}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function dateStartSql(dateOnly: string): string {
  return `${dateOnly} 00:00:00.000`;
}

function dateRangeLabel(start: string, end: string): string {
  return start === end ? start : `${start} s.d. ${end}`;
}

async function getKnownDeviceIds(): Promise<string[]> {
  const liveIds = getAllPM2120Data().map((item) => item.telemetry.deviceId);
  let storedIds: string[] = [];
  try {
    storedIds = await getPM2120DeviceIds();
  } catch (error) {
    console.error("[Telegram] Failed to list PM2120 devices:", error);
  }
  return [...new Set([...storedIds, ...liveIds])].sort();
}

function getLiveDevices(deviceId?: string): StoredPM2120Data[] {
  const all = getAllPM2120Data();
  return deviceId
    ? all.filter((item) => item.telemetry.deviceId === deviceId)
    : all;
}

function formatTelemetryBlock(item: StoredPM2120Data): string {
  const data = item.telemetry;
  const e = data.electrical;
  return [
    `⚡ ${data.deviceId}`,
    `Waktu ukur: ${formatWibTimestamp(data.timestamp)}`,
    `Diterima backend: ${formatWibTimestamp(item.receivedAt)}`,
    `Tegangan L1/L2/L3: ${numberText(e.voltage.l1n, 1)} / ${numberText(e.voltage.l2n, 1)} / ${numberText(e.voltage.l3n, 1)} V`,
    `Tegangan L-L: ${numberText(e.voltage.l12, 1)} / ${numberText(e.voltage.l23, 1)} / ${numberText(e.voltage.l31, 1)} V`,
    `Arus L1/L2/L3/N: ${numberText(e.current.l1)} / ${numberText(e.current.l2)} / ${numberText(e.current.l3)} / ${numberText(e.current.neutral)} A`,
    `Active Power L1/L2/L3/Total: ${numberText(e.activePower.l1, 3)} / ${numberText(e.activePower.l2, 3)} / ${numberText(e.activePower.l3, 3)} / ${numberText(e.activePower.total, 3)} kW`,
    `Active Energy Total: ${numberText(e.activeEnergyTotal, 3)} kWh`,
    `Frequency: ${numberText(e.frequency, 2)} Hz`,
    `True PF L1/L2/L3/Total: ${numberText(e.truePowerFactor.l1, 3)} / ${numberText(e.truePowerFactor.l2, 3)} / ${numberText(e.truePowerFactor.l3, 3)} / ${numberText(e.truePowerFactor.total, 3)}`,
  ].join("\n");
}

function buildLatestDataMessage(deviceId?: string): string | null {
  const devices = getLiveDevices(deviceId);
  if (devices.length === 0) return null;
  return [
    "MONITORING LISTRIK PM2120 — DATA TERBARU",
    `Waktu laporan: ${formatWibTimestamp(getCurrentWIBTimestamp())} WIB`,
    "",
    ...devices.map(formatTelemetryBlock),
  ].join("\n\n");
}

function buildMetricMessage(
  title: string,
  deviceId: string | undefined,
  values: (data: PM2120Telemetry) => string[],
): string {
  const devices = getLiveDevices(deviceId);
  if (devices.length === 0) return `Belum ada data realtime${deviceId ? ` untuk ${deviceId}` : ""}.`;

  return [
    `MONITORING PM2120 — ${title}`,
    `Waktu: ${formatWibTimestamp(getCurrentWIBTimestamp())} WIB`,
    "",
    ...devices.map((item) => [
      `Perangkat: ${item.telemetry.deviceId}`,
      ...values(item.telemetry),
    ].join("\n")),
  ].join("\n\n");
}

function buildVoltageMessage(deviceId?: string): string {
  return buildMetricMessage("TEGANGAN", deviceId, (data) => {
    const v = data.electrical.voltage;
    return [
      `L1-N: ${numberText(v.l1n, 1)} V`,
      `L2-N: ${numberText(v.l2n, 1)} V`,
      `L3-N: ${numberText(v.l3n, 1)} V`,
      `L1-L2: ${numberText(v.l12, 1)} V`,
      `L2-L3: ${numberText(v.l23, 1)} V`,
      `L3-L1: ${numberText(v.l31, 1)} V`,
    ];
  });
}

function buildCurrentMessage(deviceId?: string): string {
  return buildMetricMessage("ARUS", deviceId, (data) => {
    const c = data.electrical.current;
    return [
      `L1: ${numberText(c.l1)} A`,
      `L2: ${numberText(c.l2)} A`,
      `L3: ${numberText(c.l3)} A`,
      `Netral: ${numberText(c.neutral)} A`,
    ];
  });
}

function buildPowerMessage(deviceId?: string): string {
  return buildMetricMessage("ACTIVE POWER", deviceId, (data) => {
    const p = data.electrical.activePower;
    return [
      `L1: ${numberText(p.l1, 3)} kW`,
      `L2: ${numberText(p.l2, 3)} kW`,
      `L3: ${numberText(p.l3, 3)} kW`,
      `Total: ${numberText(p.total, 3)} kW`,
    ];
  });
}

function buildPfMessage(deviceId?: string): string {
  return buildMetricMessage("TRUE POWER FACTOR", deviceId, (data) => {
    const pf = data.electrical.truePowerFactor;
    return [
      `L1: ${numberText(pf.l1, 3)}`,
      `L2: ${numberText(pf.l2, 3)}`,
      `L3: ${numberText(pf.l3, 3)}`,
      `Total: ${numberText(pf.total, 3)}`,
    ];
  });
}

function buildFrequencyMessage(deviceId?: string): string {
  return buildMetricMessage("FREQUENSI", deviceId, (data) => [
    `Frequency: ${numberText(data.electrical.frequency, 2)} Hz`,
  ]);
}

interface EnergyPeriod {
  label: string;
  fromWib?: string;
  toWibExclusive?: string;
}

async function buildEnergyCostReport(
  period: EnergyPeriod,
  selectedDeviceId?: string,
): Promise<string> {
  const deviceIds = selectedDeviceId
    ? [selectedDeviceId]
    : await getKnownDeviceIds();

  if (deviceIds.length === 0) {
    return "Belum ada perangkat PM2120 atau histori energi di database.";
  }

  const lines = [
    "ESTIMASI BIAYA ENERGI PLN",
    `Periode: ${period.label}`,
    "Metode: selisih register Active Energy Total (kWh)",
    "",
  ];

  let totalEnergy = 0;
  let totalCost = 0;
  let pricedDevices = 0;
  let incomplete = false;

  for (const id of deviceIds) {
    const [summary, settings] = await Promise.all([
      getPM2120EnergySummary(id, period.fromWib, period.toWibExclusive),
      getPM2120AlertSettings(id),
    ]);

    const tariff = settings?.energyTariffPerKwh ?? null;
    lines.push(`Perangkat: ${id}`);
    lines.push(`Register awal: ${numberText(summary.baselineKwh, 3)} kWh`);
    lines.push(`Register akhir: ${numberText(summary.latestKwh, 3)} kWh`);

    if (summary.recordCount === 0 || summary.latestKwh === null) {
      lines.push("Konsumsi: data tidak tersedia pada periode ini");
      incomplete = true;
    } else if (summary.meterResetDetected) {
      lines.push("Konsumsi: tidak dihitung — terdeteksi penurunan/reset register meter");
      incomplete = true;
    } else if (summary.consumedKwh === null) {
      lines.push("Konsumsi: belum dapat dihitung — sampel energi tidak mencukupi");
      incomplete = true;
    } else {
      lines.push(`Konsumsi: ${numberText(summary.consumedKwh, 3)} kWh${summary.partialBaseline ? " (parsial; baseline sebelum periode tidak tersedia)" : ""}`);
      if (summary.partialBaseline) incomplete = true;
      totalEnergy += summary.consumedKwh;

      if (tariff === null) {
        lines.push("Tarif: belum dikonfigurasi untuk perangkat ini");
        incomplete = true;
      } else {
        const cost = summary.consumedKwh * tariff;
        lines.push(`Tarif: ${currencyText(tariff)}/kWh`);
        lines.push(`Estimasi biaya: ${currencyText(cost)}`);
        totalCost += cost;
        pricedDevices += 1;
      }
    }

    if (summary.latestAt) {
      lines.push(`Pembacaan akhir: ${formatWibTimestamp(summary.latestAt)} WIB`);
    }
    lines.push("");
  }

  if (pricedDevices > 0) {
    const allDevicesPriced = pricedDevices === deviceIds.length && !incomplete;
    lines.push(`${allDevicesPriced ? "TOTAL ESTIMASI BIAYA" : "SUBTOTAL BIAYA YANG DAPAT DIHITUNG"}: ${currencyText(totalCost)}`);
    lines.push(`Energi terhitung: ${numberText(totalEnergy, 3)} kWh`);
    if (!allDevicesPriced) {
      lines.push("Catatan: total belum mencakup perangkat yang datanya tidak lengkap, register ter-reset, atau tarifnya belum tersedia.");
    }
  } else {
    lines.push("TOTAL BIAYA: belum dapat dihitung karena data energi atau tarif belum tersedia.");
  }

  lines.push("", "Catatan: tarif memakai nilai saat ini pada pengaturan perangkat; histori perubahan tarif belum direkam. Estimasi tidak termasuk pajak, biaya administrasi, abonemen, atau komponen tagihan PLN lainnya.");
  lines.push("Perhitungan mengasumsikan register meter tidak mengalami reset lalu naik kembali di tengah periode.");
  return lines.join("\n");
}

async function buildEnergyRegisterReport(deviceId?: string): Promise<string> {
  const ids = deviceId ? [deviceId] : await getKnownDeviceIds();
  if (ids.length === 0) return "Belum ada perangkat PM2120 atau histori energi.";

  const lines = [
    "MONITORING ENERGI PM2120",
    `Waktu: ${formatWibTimestamp(getCurrentWIBTimestamp())} WIB`,
    "",
  ];

  for (const id of ids) {
    const summary = await getPM2120EnergySummary(id);
    lines.push(`Perangkat: ${id}`);
    lines.push(`Register Active Energy Total: ${numberText(summary.latestKwh, 3)} kWh`);
    lines.push(`Konsumsi sejak sampel pertama tersimpan: ${summary.meterResetDetected ? "tidak dapat dihitung (register ter-reset)" : `${numberText(summary.consumedKwh, 3)} kWh`}`);
    lines.push(`Jumlah sampel energi tersimpan: ${summary.recordCount}`);
    lines.push(`Pembacaan terakhir: ${formatWibTimestamp(summary.latestAt)} WIB`);
    lines.push("");
  }

  return lines.join("\n");
}

async function buildTariffReport(deviceId?: string): Promise<string> {
  const ids = deviceId ? [deviceId] : await getKnownDeviceIds();
  if (ids.length === 0) return "Belum ada perangkat PM2120.";

  const lines = ["TARIF ENERGI PLN PM2120", ""];
  for (const id of ids) {
    const settings = await getPM2120AlertSettings(id);
    const tariff = settings?.energyTariffPerKwh ?? null;
    lines.push(`${id}: ${tariff === null ? "belum dikonfigurasi" : `${currencyText(tariff)}/kWh`}`);
  }
  lines.push("", "Tarif diambil dari energy_tariff_per_kwh pada pengaturan PM2120 masing-masing perangkat.");
  return lines.join("\n");
}

async function buildAlertSettingsReport(deviceId?: string): Promise<string> {
  const ids = deviceId ? [deviceId] : await getKnownDeviceIds();
  if (ids.length === 0) return "Belum ada perangkat PM2120.";

  const lines = ["PENGATURAN BATAS PM2120", ""];
  for (const id of ids) {
    const settings = await getPM2120AlertSettings(id);
    lines.push(`Perangkat: ${id}`);
    lines.push(`Tegangan L-N: ${numberText(settings?.voltageMin ?? env.pm2120VoltageMin, 1)} – ${numberText(settings?.voltageMax ?? env.pm2120VoltageMax, 1)} V`);
    lines.push(`Tegangan L-L: ${numberText(settings?.voltageLLMin, 1)} – ${numberText(settings?.voltageLLMax, 1)} V`);
    lines.push(`Arus maksimum: ${numberText(settings?.currentMax ?? env.pm2120CurrentMax)} A`);
    lines.push(`Power factor minimum: ${numberText(settings?.truePowerFactorMin ?? env.pm2120PowerFactorMin, 3)}`);
    lines.push(`Tarif energi: ${settings?.energyTariffPerKwh === null || settings?.energyTariffPerKwh === undefined ? "belum diatur" : `${currencyText(settings.energyTariffPerKwh)}/kWh`}`);
    lines.push("");
  }
  return lines.join("\n");
}

function buildActiveAlertsReport(): string {
  const active = [...alertStates.entries()].filter(([, isActive]) => isActive);
  if (active.length === 0) return "Tidak ada alarm PM2120 yang sedang aktif menurut status alert backend.";

  return [
    "ALARM PM2120 AKTIF",
    "",
    ...active.map(([key]) => `🚨 ${key.replaceAll(":", " | ")}`),
    "",
    "Status alarm berasal dari transisi alert yang telah diproses backend.",
  ].join("\n");
}

async function buildPeakReport(deviceId?: string): Promise<string> {
  const ids = deviceId ? [deviceId] : await getKnownDeviceIds();
  if (ids.length === 0) return "Belum ada perangkat PM2120.";

  const lines = [
    "STATISTIK DAYA PM2120",
    `Waktu: ${formatWibTimestamp(getCurrentWIBTimestamp())} WIB`,
    "",
  ];

  for (const id of ids) {
    const stats = await getPM2120DashboardPowerStats(id);
    lines.push(`Perangkat: ${id}`);
    lines.push(`Daya rata-rata 24 jam: ${numberText(stats.averagePower24h, 3)} kW`);
    lines.push(`Daya puncak hari ini: ${numberText(stats.peakPowerToday, 3)} kW`);
    lines.push("");
  }
  return lines.join("\n");
}

async function buildDailyReport(dateOnly: string): Promise<string> {
  const next = nextDate(dateOnly);
  const energy = await buildEnergyCostReport({
    label: dateOnly,
    fromWib: dateStartSql(dateOnly),
    toWibExclusive: dateStartSql(next),
  });
  const peak = await buildPeakReport();
  return [
    "LAPORAN HARIAN MONITORING LISTRIK PM2120",
    `Tanggal: ${dateOnly} WIB`,
    "",
    energy,
    "",
    peak,
  ].join("\n");
}

function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return `${days} hari ${hours} jam ${minutes} menit ${remainder} detik`;
}

async function handleTelegramCommand(text: string): Promise<void> {
  const match = text.trim().match(/^\/([a-z0-9_]+)(?:@[a-z0-9_]+)?(?:\s+([\s\S]*))?$/i);
  if (!match) return;

  const command = match[1].toLowerCase();
  const args = (match[2] ?? "").trim().split(/\s+/).filter(Boolean);

  switch (command) {
    case "start":
    case "help": {
      await sendTelegramMessage([
        "COMMAND TELEGRAM — MONITORING LISTRIK PM2120",
        "",
        "/data [deviceId] — data listrik realtime",
        "/status — status backend, MQTT, dan pembacaan perangkat",
        "/autodata 30 [deviceId] — kirim data otomatis setiap 30 detik (minimum 5 detik)",
        "/stopdata — hentikan pengiriman otomatis",
        "/biaya — estimasi biaya keseluruhan sejak histori pertama",
        "/biaya hariini — estimasi biaya hari ini",
        "/biaya 2026-12-01 — estimasi biaya tanggal tertentu",
        "/biaya 2026-12-01 2026-12-02 — estimasi rentang tanggal (inklusif)",
        "/energi [deviceId] — register kumulatif dan konsumsi tersimpan",
        "/tarif [deviceId] — tarif PLN per perangkat",
        "/report — laporan energi dan daya hari ini",
        "/dailyreport on|off — laporan otomatis pukul 23.59 WIB",
        "/peak [deviceId] — daya rata-rata 24 jam dan puncak hari ini",
        "/voltage [deviceId] — tegangan per fase",
        "/current [deviceId] — arus per fase",
        "/power [deviceId] — daya aktif per fase",
        "/pf [deviceId] — true power factor per fase",
        "/frequency [deviceId] — frekuensi listrik",
        "/alert [deviceId] — batas alarm dan tarif",
        "/alerts — daftar alarm yang sedang aktif",
        "/device — daftar perangkat PM2120",
        "/mqtt — status koneksi MQTT",
        "/test — uji pengiriman Telegram",
        "/uptime — lama backend berjalan",
        "",
        "Semua tanggal menggunakan WIB. Device ID bersifat opsional jika hanya ada satu perangkat.",
      ].join("\n"));
      return;
    }

    case "data": {
      const message = buildLatestDataMessage(args[0]);
      await sendTelegramMessage(message ?? `Data realtime belum tersedia${args[0] ? ` untuk ${args[0]}` : ""}.`);
      return;
    }

    case "status": {
      const mqtt = getMqttStatus();
      const devices = getLiveDevices();
      const lines = [
        "STATUS MONITORING LISTRIK",
        `Backend uptime: ${formatDuration(process.uptime())}`,
        `MQTT: ${mqtt.state} (${mqtt.connected ? "terhubung" : "tidak terhubung"})`,
        `Koneksi MQTT terakhir: ${formatWibTimestamp(mqtt.lastConnectedAt)}`,
        `Jumlah perangkat realtime: ${devices.length}`,
      ];
      for (const item of devices) {
        const ageSeconds = Math.max(0, Math.floor((Date.now() - Date.parse(item.telemetry.timestamp)) / 1000));
        lines.push(`${item.telemetry.deviceId}: ${ageSeconds <= 30 ? "AKTIF" : "DATA LAMA"} — pembacaan ${ageSeconds} detik lalu`);
      }
      await sendTelegramMessage(lines.join("\n"));
      return;
    }

    case "autodata": {
      const seconds = Number(args[0]);
      if (!Number.isInteger(seconds) || seconds < AUTO_DATA_MIN_SECONDS || seconds > AUTO_DATA_MAX_SECONDS) {
        await sendTelegramMessage(`Format: /autodata ${AUTO_DATA_MIN_SECONDS}-${AUTO_DATA_MAX_SECONDS} [deviceId]\nContoh: /autodata 30`);
        return;
      }

      if (!botSettings) throw new Error("Konfigurasi Telegram belum siap");
      botSettings.autoDataEnabled = true;
      botSettings.autoDataIntervalSeconds = seconds;
      botSettings.autoDataDeviceId = args[1] ?? null;
      await saveTelegramBotSettings(botSettings);
      scheduleAutoData();
      await sendTelegramMessage(`Pengiriman data otomatis diaktifkan.\nInterval: setiap ${seconds} detik\nPerangkat: ${botSettings.autoDataDeviceId ?? "semua perangkat realtime"}\nGunakan /stopdata untuk menghentikan.`);
      return;
    }

    case "stopdata": {
      if (!botSettings) throw new Error("Konfigurasi Telegram belum siap");
      botSettings.autoDataEnabled = false;
      await saveTelegramBotSettings(botSettings);
      scheduleAutoData();
      await sendTelegramMessage("Pengiriman data otomatis dihentikan.");
      return;
    }

    case "biaya": {
      if (args.length === 0) {
        await sendTelegramMessage(await buildEnergyCostReport({ label: "Seluruh histori tersimpan" }));
        return;
      }

      if (args[0].toLowerCase() === "hariini") {
        const today = getTodayWib();
        await sendTelegramMessage(await buildEnergyCostReport({
          label: `${today} (hari ini)`,
          fromWib: dateStartSql(today),
          toWibExclusive: getWibSqlNow(),
        }, args[1]));
        return;
      }

      if (!isValidDateOnly(args[0])) {
        await sendTelegramMessage("Format biaya tidak valid. Gunakan /biaya, /biaya hariini, /biaya YYYY-MM-DD, atau /biaya YYYY-MM-DD YYYY-MM-DD.");
        return;
      }

      const startDate = args[0];
      const endDate = args[1] && isValidDateOnly(args[1]) ? args[1] : startDate;
      const deviceId = args[1] && !isValidDateOnly(args[1]) ? args[1] : args[2];
      if (endDate < startDate) {
        await sendTelegramMessage("Tanggal akhir tidak boleh lebih awal dari tanggal awal.");
        return;
      }

      await sendTelegramMessage(await buildEnergyCostReport({
        label: dateRangeLabel(startDate, endDate),
        fromWib: dateStartSql(startDate),
        toWibExclusive: dateStartSql(nextDate(endDate)),
      }, deviceId));
      return;
    }

    case "energi": {
      await sendTelegramMessage(await buildEnergyRegisterReport(args[0]));
      return;
    }

    case "tarif": {
      await sendTelegramMessage(await buildTariffReport(args[0]));
      return;
    }

    case "report": {
      await sendTelegramMessage(await buildDailyReport(getTodayWib()));
      return;
    }

    case "dailyreport": {
      if (!botSettings) throw new Error("Konfigurasi Telegram belum siap");
      const action = (args[0] ?? "").toLowerCase();
      if (action === "on") {
        botSettings.dailyReportEnabled = true;
        await saveTelegramBotSettings(botSettings);
        await sendTelegramMessage("Laporan harian otomatis AKTIF. Laporan dikirim setiap hari sekitar pukul 23.59 WIB.");
      } else if (action === "off") {
        botSettings.dailyReportEnabled = false;
        await saveTelegramBotSettings(botSettings);
        await sendTelegramMessage("Laporan harian otomatis NONAKTIF.");
      } else {
        await sendTelegramMessage(`Laporan harian otomatis: ${botSettings.dailyReportEnabled ? "AKTIF" : "NONAKTIF"}\nGunakan /dailyreport on atau /dailyreport off.`);
      }
      return;
    }

    case "peak": {
      await sendTelegramMessage(await buildPeakReport(args[0]));
      return;
    }

    case "voltage":
      await sendTelegramMessage(buildVoltageMessage(args[0]));
      return;

    case "current":
      await sendTelegramMessage(buildCurrentMessage(args[0]));
      return;

    case "power":
      await sendTelegramMessage(buildPowerMessage(args[0]));
      return;

    case "pf":
      await sendTelegramMessage(buildPfMessage(args[0]));
      return;

    case "frequency":
      await sendTelegramMessage(buildFrequencyMessage(args[0]));
      return;

    case "alert": {
      await sendTelegramMessage(await buildAlertSettingsReport(args[0]));
      return;
    }

    case "alerts": {
      await sendTelegramMessage(buildActiveAlertsReport());
      return;
    }

    case "device": {
      const ids = await getKnownDeviceIds();
      if (ids.length === 0) {
        await sendTelegramMessage("Belum ada perangkat PM2120 yang terdeteksi atau tersimpan.");
        return;
      }
      const live = new Map(getLiveDevices().map((item) => [item.telemetry.deviceId, item]));
      const lines = ["DAFTAR PERANGKAT PM2120", ""];
      for (const id of ids) {
        const item = live.get(id);
        lines.push(`${id}: ${item ? `REALTIME — ${formatWibTimestamp(item.telemetry.timestamp)} WIB` : "tidak ada data realtime saat ini"}`);
      }
      await sendTelegramMessage(lines.join("\n"));
      return;
    }

    case "mqtt": {
      const mqtt = getMqttStatus();
      await sendTelegramMessage([
        "STATUS KONEKSI MQTT",
        `Status: ${mqtt.state}`,
        `Connected: ${mqtt.connected ? "Ya" : "Tidak"}`,
        `Terakhir terhubung: ${formatWibTimestamp(mqtt.lastConnectedAt)}`,
        `Terakhir terputus: ${formatWibTimestamp(mqtt.lastDisconnectedAt)}`,
      ].join("\n"));
      return;
    }

    case "test": {
      await sendTelegramMessage(`✅ Test Telegram berhasil.\nWaktu: ${formatWibTimestamp(getCurrentWIBTimestamp())} WIB`);
      return;
    }

    case "uptime": {
      const memory = process.memoryUsage();
      await sendTelegramMessage([
        "BACKEND UPTIME",
        `Durasi: ${formatDuration(process.uptime())}`,
        `Memory RSS: ${numberText(memory.rss / 1024 / 1024, 1)} MB`,
        `Heap used: ${numberText(memory.heapUsed / 1024 / 1024, 1)} MB`,
        `Waktu server: ${formatWibTimestamp(getCurrentWIBTimestamp())} WIB`,
      ].join("\n"));
      return;
    }

    default:
      await sendTelegramMessage(`Command /${command} tidak dikenal. Gunakan /help untuk melihat daftar command.`);
  }
}

function scheduleAutoData(): void {
  if (autoDataTimer) {
    clearTimeout(autoDataTimer);
    autoDataTimer = null;
  }

  if (
    !telegramRunning ||
    !botSettings?.autoDataEnabled ||
    !botSettings.autoDataIntervalSeconds
  ) return;

  autoDataTimer = setTimeout(async () => {
    try {
      const message = buildLatestDataMessage(botSettings?.autoDataDeviceId ?? undefined);
      if (message) await sendTelegramMessage(message);
    } catch (error) {
      console.error("[Telegram] Automatic telemetry delivery failed:", error);
    } finally {
      scheduleAutoData();
    }
  }, botSettings.autoDataIntervalSeconds * 1000);
}

async function checkDailyReportSchedule(): Promise<void> {
  if (!telegramRunning || !botSettings?.dailyReportEnabled || dailyReportInProgress) return;

  const now = getCurrentWIBTimestamp();
  const date = now.slice(0, 10);
  const time = now.slice(11, 19);
  if (time < "23:59:00" || botSettings.dailyReportLastSentDate === date) return;

  dailyReportInProgress = true;
  try {
    const report = await buildDailyReport(date);
    await sendTelegramMessage(report);
    await markTelegramDailyReportSent(date);
    botSettings.dailyReportLastSentDate = date;
  } catch (error) {
    console.error("[Telegram] Daily report failed:", error);
  } finally {
    dailyReportInProgress = false;
  }
}

async function registerTelegramCommands(): Promise<void> {
  await telegramApiRequest("setMyCommands", { commands: TELEGRAM_COMMANDS });
}

async function pollTelegramUpdates(): Promise<void> {
  if (pollingPromise) return pollingPromise;

  pollingPromise = (async () => {
    while (telegramRunning) {
      const controller = new AbortController();
      pollingController = controller;

      try {
        const params = new URLSearchParams({
          offset: String(telegramUpdateOffset),
          timeout: String(TELEGRAM_POLL_TIMEOUT_SECONDS),
          allowed_updates: JSON.stringify(["message"]),
        });
        const response = await fetch(`${telegramApiUrl("getUpdates")}?${params.toString()}`, {
          method: "GET",
          signal: controller.signal,
        });
        const result = await response.json() as TelegramApiEnvelope<TelegramUpdate[]>;

        if (!response.ok || !result.ok) {
          throw new Error(result.description ?? `Telegram polling error: ${response.status}`);
        }

        for (const update of result.result ?? []) {
          if (!telegramRunning) break;

          const message = update.message;
          if (message && String(message.chat.id) === env.telegramChatId.trim() && message.text) {
            try {
              await handleTelegramCommand(message.text);
            } catch (error) {
              console.error("[Telegram] Command failed:", error);
              try {
                await sendTelegramMessage(`Command gagal diproses: ${error instanceof Error ? error.message : "Kesalahan internal"}`);
              } catch (sendError) {
                console.error("[Telegram] Failed to send command error:", sendError);
              }
            }
          }

          telegramUpdateOffset = Math.max(telegramUpdateOffset, update.update_id + 1);
          if (botSettings) {
            botSettings.telegramUpdateOffset = telegramUpdateOffset;
            try {
              await saveTelegramBotSettings(botSettings);
            } catch (error) {
              console.error("[Telegram] Failed to persist update offset:", error);
            }
          }
        }
      } catch (error) {
        if (telegramRunning && !(error instanceof Error && error.name === "AbortError")) {
          console.error("[Telegram] Polling error:", error);
          await new Promise((resolve) => setTimeout(resolve, 3000));
        }
      } finally {
        if (pollingController === controller) pollingController = null;
      }
    }
  })().finally(() => {
    pollingPromise = null;
  });

  return pollingPromise;
}

export function startTelegramBot(): void {
  if (!isTelegramConfigured()) {
    console.log("[Telegram] Bot disabled: token/chat ID belum dikonfigurasi");
    return;
  }
  if (telegramRunning) return;

  telegramRunning = true;
  void (async () => {
    try {
      await ensureTelegramBotSettingsTable();
      if (!telegramRunning) return;
      botSettings = await getTelegramBotSettings();
      if (!telegramRunning) return;
      telegramUpdateOffset = botSettings.telegramUpdateOffset;

      try {
        await registerTelegramCommands();
      } catch (error) {
        console.error("[Telegram] Failed to register command menu:", error);
      }

      scheduleAutoData();
      if (dailyReportTimer) clearInterval(dailyReportTimer);
      dailyReportTimer = setInterval(() => {
        void checkDailyReportSchedule();
      }, DAILY_REPORT_CHECK_MS);

      console.log("[Telegram] Command polling started");
      void pollTelegramUpdates();
    } catch (error) {
      telegramRunning = false;
      console.error("[Telegram] Bot initialization failed:", error);
    }
  })();
}

export function stopTelegramBot(): void {
  telegramRunning = false;
  pollingController?.abort();
  pollingController = null;

  if (autoDataTimer) clearTimeout(autoDataTimer);
  if (dailyReportTimer) clearInterval(dailyReportTimer);
  autoDataTimer = null;
  dailyReportTimer = null;
}
