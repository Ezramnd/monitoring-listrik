import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { pool } from "../config/database.js";

import type {
  PM2120Telemetry,
} from "../schemas/pm2120.schema.js";



interface PM2120HistoryRow extends RowDataPacket {
  id: number;
  record_id: string | null;
  device_id: string;

  voltage_l1n: string | null;
  voltage_l2n: string | null;
  voltage_l3n: string | null;

  voltage_l12: string | null;
  voltage_l23: string | null;
  voltage_l31: string | null;

  current_l1: string | null;
  current_l2: string | null;
  current_l3: string | null;
  current_neutral: string | null;

  active_power_l1: string | null;
  active_power_l2: string | null;
  active_power_l3: string | null;
  active_power_total: string | null;

  active_energy_total: string | null;
  frequency_hz: string | null;

  true_pf_l1: string | null;
  true_pf_l2: string | null;
  true_pf_l3: string | null;
  true_pf_total: string | null;

  measured_at: string;
  received_at: string;
}

function toMySQLDate(
  isoTimestamp: string
): string {

  const match = isoTimestamp.match(
    /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?\+07:00$/
  );

  if (!match) {

    throw new Error(
      "Invalid WIB timestamp: " + isoTimestamp
    );

  }

  const date = match[1];
  const time = match[2];

  const milliseconds =
    (match[3] ?? "").padEnd(3, "0");

  return `${date} ${time}.${milliseconds}`;
}

function toNullableNumber(
  value: string | null
): number | null {

  if (value === null) {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? parsed
    : null;

}


// ==========================================================
// PM2120 EXPORT FIELD MAPPING
// ==========================================================

export const PM2120_EXPORT_FIELD_COLUMNS = {

  "voltage.l1n": "voltage_l1n",
  "voltage.l2n": "voltage_l2n",
  "voltage.l3n": "voltage_l3n",

  "voltage.l12": "voltage_l12",
  "voltage.l23": "voltage_l23",
  "voltage.l31": "voltage_l31",

  "current.l1": "current_l1",
  "current.l2": "current_l2",
  "current.l3": "current_l3",
  "current.neutral": "current_neutral",

  "activePower.l1": "active_power_l1",
  "activePower.l2": "active_power_l2",
  "activePower.l3": "active_power_l3",
  "activePower.total": "active_power_total",

  "activeEnergyTotal": "active_energy_total",

  "truePowerFactor.l1": "true_pf_l1",
  "truePowerFactor.l2": "true_pf_l2",
  "truePowerFactor.l3": "true_pf_l3",
  "truePowerFactor.total": "true_pf_total",

} as const;

export type PM2120ExportField =
  keyof typeof PM2120_EXPORT_FIELD_COLUMNS;


// ==========================================================
// EXPORT DATABASE ROW
// ==========================================================

interface PM2120ExportDbRow extends RowDataPacket {

  id: number;

  measured_at: string;

}


// ==========================================
// SAVE PM2120 TELEMETRY
// ==========================================

export async function savePM2120Telemetry(
  data: PM2120Telemetry
): Promise<void> {

  const {
    voltage,
    current,
    activePower,
    activeEnergyTotal,
    truePowerFactor,
  } = data.electrical;

  await pool.execute(
    `
    INSERT INTO pm2120_telemetry (

      record_id,
      device_id,

      voltage_l1n,
      voltage_l2n,
      voltage_l3n,

      voltage_l12,
      voltage_l23,
      voltage_l31,

      current_l1,
      current_l2,
      current_l3,
      current_neutral,

      active_power_l1,
      active_power_l2,
      active_power_l3,
      active_power_total,

      active_energy_total,
      frequency_hz,

      true_pf_l1,
      true_pf_l2,
      true_pf_l3,
      true_pf_total,

      measured_at

    )

    VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )

    ON DUPLICATE KEY UPDATE
      record_id = record_id
    `,
    [
      data.recordId ?? null,
      data.deviceId,

      voltage.l1n,
      voltage.l2n,
      voltage.l3n,

      voltage.l12,
      voltage.l23,
      voltage.l31,

      current.l1,
      current.l2,
      current.l3,
      current.neutral,

      activePower.l1,
      activePower.l2,
      activePower.l3,
      activePower.total,

      activeEnergyTotal,
      data.electrical.frequency ?? null,

      truePowerFactor.l1,
      truePowerFactor.l2,
      truePowerFactor.l3,
      truePowerFactor.total,

      toMySQLDate(data.timestamp),
    ]
  );
}

// ==========================================
// GET PM2120 HISTORY
// ==========================================


export async function getPM2120History(
  deviceId: string,
  limit = 50,
  offset = 0
) {

  const safeLimit = Math.min(
    Math.max(Math.trunc(limit), 1),
    100
  );

  const safeOffset = Math.max(
    Math.trunc(offset),
    0
  );

  const [rows] = await pool.execute<
    PM2120HistoryRow[]
  >(
    `
    SELECT *
    FROM pm2120_telemetry
    WHERE device_id = ?
    ORDER BY measured_at DESC, id DESC
    LIMIT ? OFFSET ?
    `,
    [
      deviceId,
      safeLimit,
      safeOffset
    ]
  );

  return rows.map((row) => ({

    id: row.id,
    recordId: row.record_id,
    deviceId: row.device_id,

    timestamp:
      `${row.measured_at.replace(" ", "T")}+07:00`,

    receivedAt:
      `${row.received_at.replace(" ", "T")}+07:00`,

    measurementType: "THREE_PHASE" as const,

    electrical: {

      voltage: {
        l1n: toNullableNumber(row.voltage_l1n),
        l2n: toNullableNumber(row.voltage_l2n),
        l3n: toNullableNumber(row.voltage_l3n),

        l12: toNullableNumber(row.voltage_l12),
        l23: toNullableNumber(row.voltage_l23),
        l31: toNullableNumber(row.voltage_l31),
      },

      current: {
        l1: toNullableNumber(row.current_l1),
        l2: toNullableNumber(row.current_l2),
        l3: toNullableNumber(row.current_l3),
        neutral: toNullableNumber(row.current_neutral),
      },

      activePower: {
        l1: toNullableNumber(row.active_power_l1),
        l2: toNullableNumber(row.active_power_l2),
        l3: toNullableNumber(row.active_power_l3),
        total: toNullableNumber(row.active_power_total),
      },

      activeEnergyTotal:
        toNullableNumber(row.active_energy_total),

      frequency:
        toNullableNumber(row.frequency_hz),

      truePowerFactor: {
        l1: toNullableNumber(row.true_pf_l1),
        l2: toNullableNumber(row.true_pf_l2),
        l3: toNullableNumber(row.true_pf_l3),
        total: toNullableNumber(row.true_pf_total),
      },

    },
  }));
}


// ==========================================
// COUNT PM2120 HISTORY
// ==========================================

export async function getPM2120HistoryCount(
  deviceId: string
): Promise<number> {

  const [rows] = await pool.execute<
    (RowDataPacket & { total: number })[]
  >(
    `
    SELECT COUNT(*) AS total
    FROM pm2120_telemetry
    WHERE device_id = ?
    `,
    [deviceId]
  );

  return Number(rows[0]?.total ?? 0);
}


// ==========================================================
// COUNT EXPORT RECORDS
// ==========================================================

export async function getPM2120ExportHistoryCount(
  deviceId: string,
  fromWib: string,
  toWib: string
): Promise<number> {

  const [rows] = await pool.execute<
    (RowDataPacket & {
      total: number | string;
    })[]
  >(
    `
    SELECT COUNT(*) AS total
    FROM pm2120_telemetry
    WHERE device_id = ?
      AND measured_at >= ?
      AND measured_at <= ?
    `,
    [
      deviceId,
      fromWib,
      toWib,
    ]
  );

  return Number(rows[0]?.total ?? 0);

}


// ==========================================================
// GET ENERGY BASELINE BEFORE EXPORT PERIOD
// ==========================================================

export async function getPM2120EnergyBaseline(
  deviceId: string,
  fromWib: string
): Promise<number | null> {

  interface BaselineRow extends RowDataPacket {
    active_energy_total: string | null;
  }

  const [rows] = await pool.execute<BaselineRow[]>(
    `
    SELECT active_energy_total
    FROM pm2120_telemetry
    WHERE device_id = ?
      AND measured_at < ?
      AND active_energy_total IS NOT NULL
    ORDER BY measured_at DESC, id DESC
    LIMIT 1
    `,
    [
      deviceId,
      fromWib,
    ]
  );

  if (rows.length === 0) {
    return null;
  }

  return toNullableNumber(
    rows[0].active_energy_total
  );

}


// ==========================================================
// PM2120 DEVICE DISCOVERY
// ==========================================================

export async function getPM2120DeviceIds(): Promise<string[]> {
  const [rows] = await pool.execute<
    (RowDataPacket & { device_id: string })[]
  >(
    `
    SELECT DISTINCT device_id
    FROM pm2120_telemetry
    WHERE device_id IS NOT NULL AND device_id <> ''
    ORDER BY device_id ASC
    `
  );

  return rows.map((row) => String(row.device_id));
}


// ==========================================================
// PM2120 ENERGY SUMMARY
// Energy is calculated from the cumulative active-energy
// register. Period boundaries use WIB and an exclusive end.
// ==========================================================

export interface PM2120EnergySummary {
  baselineKwh: number | null;
  latestKwh: number | null;
  consumedKwh: number | null;
  baselineAt: string | null;
  latestAt: string | null;
  recordCount: number;
  partialBaseline: boolean;
  meterResetDetected: boolean;
}

interface PM2120EnergyReadingRow extends RowDataPacket {
  active_energy_total: string | number | null;
  measured_at: string;
}

interface PM2120EnergyCountRow extends RowDataPacket {
  total: number | string;
}

function mapEnergyReading(
  row: PM2120EnergyReadingRow | undefined
): { kwh: number; measuredAt: string } | null {
  if (!row || row.active_energy_total === null) return null;

  const kwh = Number(row.active_energy_total);
  if (!Number.isFinite(kwh)) return null;

  return {
    kwh,
    measuredAt: String(row.measured_at),
  };
}

/**
 * Without a date range, compares the first and latest stored meter
 * registers. With a range, compares the last register before the
 * range against the last register inside it. If no pre-period
 * baseline exists, the first in-range sample is used and flagged
 * as partial so the caller can disclose the limitation.
 * `toWibExclusive` is exclusive (normally next-day 00:00 WIB).
 */
export async function getPM2120EnergySummary(
  deviceId: string,
  fromWib?: string,
  toWibExclusive?: string
): Promise<PM2120EnergySummary> {
  if (Boolean(fromWib) !== Boolean(toWibExclusive)) {
    throw new Error("Both energy period boundaries must be supplied");
  }

  let baselineRow: PM2120EnergyReadingRow | undefined;
  let latestRow: PM2120EnergyReadingRow | undefined;
  let recordCount = 0;
  let partialBaseline = false;
  const isOverallSummary = !fromWib || !toWibExclusive;

  if (isOverallSummary) {
    const [firstRows] = await pool.execute<PM2120EnergyReadingRow[]>(
      `
      SELECT active_energy_total, measured_at
      FROM pm2120_telemetry
      WHERE device_id = ? AND active_energy_total IS NOT NULL
      ORDER BY measured_at ASC, id ASC
      LIMIT 1
      `,
      [deviceId]
    );

    const [lastRows] = await pool.execute<PM2120EnergyReadingRow[]>(
      `
      SELECT active_energy_total, measured_at
      FROM pm2120_telemetry
      WHERE device_id = ? AND active_energy_total IS NOT NULL
      ORDER BY measured_at DESC, id DESC
      LIMIT 1
      `,
      [deviceId]
    );

    const [countRows] = await pool.execute<PM2120EnergyCountRow[]>(
      `
      SELECT COUNT(*) AS total
      FROM pm2120_telemetry
      WHERE device_id = ? AND active_energy_total IS NOT NULL
      `,
      [deviceId]
    );

    baselineRow = firstRows[0];
    latestRow = lastRows[0];
    recordCount = Number(countRows[0]?.total ?? 0);
  } else {
    const [baselineRows] = await pool.execute<PM2120EnergyReadingRow[]>(
      `
      SELECT active_energy_total, measured_at
      FROM pm2120_telemetry
      WHERE device_id = ?
        AND measured_at < ?
        AND active_energy_total IS NOT NULL
      ORDER BY measured_at DESC, id DESC
      LIMIT 1
      `,
      [deviceId, fromWib]
    );

    const [firstInRangeRows] = await pool.execute<PM2120EnergyReadingRow[]>(
      `
      SELECT active_energy_total, measured_at
      FROM pm2120_telemetry
      WHERE device_id = ?
        AND measured_at >= ?
        AND measured_at < ?
        AND active_energy_total IS NOT NULL
      ORDER BY measured_at ASC, id ASC
      LIMIT 1
      `,
      [deviceId, fromWib, toWibExclusive]
    );

    const [lastInRangeRows] = await pool.execute<PM2120EnergyReadingRow[]>(
      `
      SELECT active_energy_total, measured_at
      FROM pm2120_telemetry
      WHERE device_id = ?
        AND measured_at >= ?
        AND measured_at < ?
        AND active_energy_total IS NOT NULL
      ORDER BY measured_at DESC, id DESC
      LIMIT 1
      `,
      [deviceId, fromWib, toWibExclusive]
    );

    const [countRows] = await pool.execute<PM2120EnergyCountRow[]>(
      `
      SELECT COUNT(*) AS total
      FROM pm2120_telemetry
      WHERE device_id = ?
        AND measured_at >= ?
        AND measured_at < ?
        AND active_energy_total IS NOT NULL
      `,
      [deviceId, fromWib, toWibExclusive]
    );

    baselineRow = baselineRows[0] ?? firstInRangeRows[0];
    latestRow = lastInRangeRows[0];
    recordCount = Number(countRows[0]?.total ?? 0);
    partialBaseline = baselineRows.length === 0 && firstInRangeRows.length > 0;
  }

  const baseline = mapEnergyReading(baselineRow);
  const latest = mapEnergyReading(latestRow);

  let consumedKwh: number | null = null;
  let meterResetDetected = false;

  if (baseline && latest) {
    const delta = latest.kwh - baseline.kwh;
    if (delta < -0.00001) {
      meterResetDetected = true;
    } else if (isOverallSummary ? recordCount >= 2 : (!partialBaseline || recordCount >= 2)) {
      consumedKwh = Math.max(0, delta);
    }
  }

  return {
    baselineKwh: baseline?.kwh ?? null,
    latestKwh: latest?.kwh ?? null,
    consumedKwh,
    baselineAt: baseline?.measuredAt ?? null,
    latestAt: latest?.measuredAt ?? null,
    recordCount,
    partialBaseline,
    meterResetDetected,
  };
}


// ==========================================================
// TELEGRAM BOT PERSISTENT SETTINGS
// The table is created lazily by the Telegram service at startup.
// ==========================================================

export interface TelegramBotSettings {
  autoDataEnabled: boolean;
  autoDataIntervalSeconds: number | null;
  autoDataDeviceId: string | null;
  dailyReportEnabled: boolean;
  dailyReportLastSentDate: string | null;
  telegramUpdateOffset: number;
}

export async function ensureTelegramBotSettingsTable(): Promise<void> {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS telegram_bot_settings (
      id TINYINT UNSIGNED NOT NULL,
      auto_data_enabled TINYINT(1) NOT NULL DEFAULT 0,
      auto_data_interval_seconds SMALLINT UNSIGNED DEFAULT NULL,
      auto_data_device_id VARCHAR(50) DEFAULT NULL,
      daily_report_enabled TINYINT(1) NOT NULL DEFAULT 0,
      daily_report_last_sent_date DATE DEFAULT NULL,
      telegram_update_offset BIGINT UNSIGNED NOT NULL DEFAULT 0,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.execute(
    `INSERT IGNORE INTO telegram_bot_settings (id) VALUES (1)`
  );
}

export async function getTelegramBotSettings(): Promise<TelegramBotSettings> {
  interface TelegramBotSettingsRow extends RowDataPacket {
    auto_data_enabled: number | string;
    auto_data_interval_seconds: number | string | null;
    auto_data_device_id: string | null;
    daily_report_enabled: number | string;
    daily_report_last_sent_date: string | null;
    telegram_update_offset: number | string;
  }

  const [rows] = await pool.execute<TelegramBotSettingsRow[]>(
    `
    SELECT
      auto_data_enabled,
      auto_data_interval_seconds,
      auto_data_device_id,
      daily_report_enabled,
      daily_report_last_sent_date,
      telegram_update_offset
    FROM telegram_bot_settings
    WHERE id = 1
    LIMIT 1
    `
  );

  const row = rows[0];
  return {
    autoDataEnabled: Number(row?.auto_data_enabled ?? 0) === 1,
    autoDataIntervalSeconds:
      row?.auto_data_interval_seconds === null || row?.auto_data_interval_seconds === undefined
        ? null
        : Number(row.auto_data_interval_seconds),
    autoDataDeviceId: row?.auto_data_device_id ?? null,
    dailyReportEnabled: Number(row?.daily_report_enabled ?? 0) === 1,
    dailyReportLastSentDate: row?.daily_report_last_sent_date
      ? String(row.daily_report_last_sent_date).slice(0, 10)
      : null,
    telegramUpdateOffset: Number(row?.telegram_update_offset ?? 0),
  };
}

export async function saveTelegramBotSettings(
  settings: TelegramBotSettings
): Promise<void> {
  await pool.execute(
    `
    INSERT INTO telegram_bot_settings (
      id,
      auto_data_enabled,
      auto_data_interval_seconds,
      auto_data_device_id,
      daily_report_enabled,
      daily_report_last_sent_date,
      telegram_update_offset
    )
    VALUES (1, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      auto_data_enabled = VALUES(auto_data_enabled),
      auto_data_interval_seconds = VALUES(auto_data_interval_seconds),
      auto_data_device_id = VALUES(auto_data_device_id),
      daily_report_enabled = VALUES(daily_report_enabled),
      daily_report_last_sent_date = VALUES(daily_report_last_sent_date),
      telegram_update_offset = VALUES(telegram_update_offset)
    `,
    [
      settings.autoDataEnabled ? 1 : 0,
      settings.autoDataIntervalSeconds,
      settings.autoDataDeviceId,
      settings.dailyReportEnabled ? 1 : 0,
      settings.dailyReportLastSentDate,
      settings.telegramUpdateOffset,
    ]
  );
}

export async function markTelegramDailyReportSent(
  dateWib: string
): Promise<void> {
  await pool.execute(
    `
    UPDATE telegram_bot_settings
    SET daily_report_last_sent_date = ?
    WHERE id = 1
    `,
    [dateWib]
  );
}


// ==========================================================
// GET EXPORT HISTORY
// ==========================================================

export async function getPM2120ExportHistory(
  deviceId: string,
  fromWib: string,
  toWib: string,
  fields: PM2120ExportField[],
  limit = 5000,
  offset = 0
) {

  const safeLimit = Math.min(
    Math.max(Math.trunc(limit), 1),
    5000
  );

  const safeOffset = Math.max(
    Math.trunc(offset),
    0
  );

  // Hanya kolom dari mapping yang diperbolehkan.
  const selectedColumns = fields.map(
    (field, index) => {

      const column =
        PM2120_EXPORT_FIELD_COLUMNS[field];

      return `${column} AS export_field_${index}`;

    }
  );

  const [rows] = await pool.execute<
    PM2120ExportDbRow[]
  >(
    `
    SELECT
      id,
      measured_at,
      ${selectedColumns.join(", ")}

    FROM pm2120_telemetry

    WHERE device_id = ?
      AND measured_at >= ?
      AND measured_at <= ?

    ORDER BY measured_at ASC, id ASC

    LIMIT ? OFFSET ?
    `,
    [
      deviceId,
      fromWib,
      toWib,
      safeLimit,
      safeOffset,
    ]
  );

  return rows.map((row) => {

    const values: Partial<
      Record<PM2120ExportField, number | null>
    > = {};

    fields.forEach((field, index) => {

      const rawValue = row[
        `export_field_${index}`
      ] as string | number | null;

      values[field] =
        rawValue === null || rawValue === undefined
          ? null
          : toNullableNumber(String(rawValue));

    });

    return {

      id: row.id,

      timestamp:
        `${row.measured_at.replace(" ", "T")}+07:00`,

      values,

    };

  });

}

export async function savePM2120TelemetryBatch(
    records: PM2120Telemetry[]
): Promise<void> {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        for (let i = 0; i < records.length; i += 250) {

            const batch = records.slice(i, i + 250);

            const rows = batch.map(data => {

                const e = data.electrical;

                return [
                    data.recordId,
                    data.deviceId,

                    e.voltage.l1n,
                    e.voltage.l2n,
                    e.voltage.l3n,

                    e.voltage.l12,
                    e.voltage.l23,
                    e.voltage.l31,

                    e.current.l1,
                    e.current.l2,
                    e.current.l3,
                    e.current.neutral,

                    e.activePower.l1,
                    e.activePower.l2,
                    e.activePower.l3,
                    e.activePower.total,

                    e.activeEnergyTotal,
                    e.frequency ?? null,

                    e.truePowerFactor.l1,
                    e.truePowerFactor.l2,
                    e.truePowerFactor.l3,
                    e.truePowerFactor.total,

                    toMySQLDate(data.timestamp),
                ];

            });

            await connection.query(
                `
                INSERT INTO pm2120_telemetry (
                    record_id,
                    device_id,
                    voltage_l1n,
                    voltage_l2n,
                    voltage_l3n,
                    voltage_l12,
                    voltage_l23,
                    voltage_l31,
                    current_l1,
                    current_l2,
                    current_l3,
                    current_neutral,
                    active_power_l1,
                    active_power_l2,
                    active_power_l3,
                    active_power_total,
                    active_energy_total,
                    frequency_hz,
                    true_pf_l1,
                    true_pf_l2,
                    true_pf_l3,
                    true_pf_total,
                    measured_at
                )
                VALUES ?
                ON DUPLICATE KEY UPDATE
                    record_id = record_id
                `,
                [rows]
            );

        }

        await connection.commit();

    } catch (error) {

        await connection.rollback();

        throw error;

    } finally {

        connection.release();

    }

}


// ==========================================================
// PM2120 ALERT SETTINGS
// ==========================================================

export interface PM2120AlertSettings {

    deviceId: string;

    voltageMin: number;

    voltageMax: number;

    voltageLLMin: number;

    voltageLLMax: number;

    currentMin: number;

    currentMax: number;

    energyTariffPerKwh: number | null;

    truePowerFactorMin: number;

}

export interface PM2120AlertSettingsInput {

    deviceId: string;

    voltageMin: number;

    voltageMax: number;

    voltageLLMin: number;

    voltageLLMax: number;

    currentMin: number;

    currentMax: number;

    energyTariffPerKwh: number;

    truePowerFactorMin: number;

}


// ==========================================================
// DATABASE ROW
// ==========================================================

interface PM2120AlertSettingsRow extends RowDataPacket {

    device_id: string;

    voltage_min: string;

    voltage_max: string;

    voltage_ll_min: string;

    voltage_ll_max: string;

    current_min: string;

    current_max: string;

    energy_tariff_per_kwh: string | null;

    true_pf_min: string;

}


// ==========================================================
// GET ALERT SETTINGS
// ==========================================================

export async function getPM2120AlertSettings(
    deviceId: string
): Promise<PM2120AlertSettings | null> {

    const [rows] = await pool.execute<
        PM2120AlertSettingsRow[]
    >(
        `
        SELECT
            device_id,
            voltage_min,
            voltage_max,
            voltage_ll_min,
            voltage_ll_max,
            current_min,
            current_max,
            energy_tariff_per_kwh,
            true_pf_min

        FROM pm2120_alert_settings

        WHERE device_id = ?

        LIMIT 1
        `,
        [deviceId]
    );

    if (rows.length === 0) {
        return null;
    }

    const row = rows[0];

    return {

        deviceId: row.device_id,

        voltageMin: Number(row.voltage_min),

        voltageMax: Number(row.voltage_max),

        voltageLLMin: Number(row.voltage_ll_min),

        voltageLLMax: Number(row.voltage_ll_max),

        currentMin: Number(row.current_min),

        currentMax: Number(row.current_max),

        energyTariffPerKwh:
            toNullableNumber(
                row.energy_tariff_per_kwh
            ),

        truePowerFactorMin:
            Number(row.true_pf_min),

    };

}


// ==========================================================
// SAVE / UPDATE ALERT SETTINGS
// ==========================================================

export async function savePM2120AlertSettings(
    settings: PM2120AlertSettingsInput
): Promise<PM2120AlertSettings> {

    await pool.execute(

        `
        INSERT INTO pm2120_alert_settings (

            device_id,

            voltage_min,

            voltage_max,

            voltage_ll_min,

            voltage_ll_max,

            current_min,

            current_max,

            energy_tariff_per_kwh,

            true_pf_min

        )

        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)

        ON DUPLICATE KEY UPDATE

            voltage_min = VALUES(voltage_min),

            voltage_max = VALUES(voltage_max),

            voltage_ll_min = VALUES(voltage_ll_min),

            voltage_ll_max = VALUES(voltage_ll_max),

            current_min = VALUES(current_min),

            current_max = VALUES(current_max),

            energy_tariff_per_kwh =
                VALUES(energy_tariff_per_kwh),

            true_pf_min = VALUES(true_pf_min)
        `,

        [

            settings.deviceId,

            settings.voltageMin,

            settings.voltageMax,

            settings.voltageLLMin,

            settings.voltageLLMax,

            settings.currentMin,

            settings.currentMax,

            settings.energyTariffPerKwh,

            settings.truePowerFactorMin,

        ]

    );

    const saved =
        await getPM2120AlertSettings(
            settings.deviceId
        );

    if (!saved) {

        throw new Error(
            "Failed to retrieve saved PM2120 settings"
        );

    }

    return saved;

}

// ==========================================================
// PM2120 DASHBOARD POWER STATISTICS
// Average power uses the last rolling 24 hours.
// Peak power uses the current WIB calendar day.
// ==========================================================

interface PM2120DashboardPowerStatsRow extends RowDataPacket {
  average_power_24h: string | number | null;
  peak_power_today: string | number | null;
}

function toWibSqlDateTime(date: Date): string {
  const wibDate = new Date(date.getTime() + 7 * 60 * 60 * 1000);

  const year = wibDate.getUTCFullYear();
  const month = String(wibDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(wibDate.getUTCDate()).padStart(2, "0");
  const hours = String(wibDate.getUTCHours()).padStart(2, "0");
  const minutes = String(wibDate.getUTCMinutes()).padStart(2, "0");
  const seconds = String(wibDate.getUTCSeconds()).padStart(2, "0");
  const milliseconds = String(wibDate.getUTCMilliseconds()).padStart(3, "0");

  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${milliseconds}`;
}

function parseAggregateNumber(
  value: string | number | null
): number | null {
  if (value === null) return null;

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

export async function getPM2120DashboardPowerStats(
  deviceId: string
): Promise<{
  averagePower24h: number | null;
  peakPowerToday: number | null;
  generatedAt: string;
}> {
  const now = new Date();
  const from24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const nowWib = toWibSqlDateTime(now);
  const from24HoursWib = toWibSqlDateTime(from24Hours);
  const todayStartWib = `${nowWib.slice(0, 10)} 00:00:00.000`;

  const [rows] = await pool.execute<PM2120DashboardPowerStatsRow[]>(
    `
    SELECT
      AVG(active_power_total) AS average_power_24h,
      MAX(
        CASE
          WHEN measured_at >= ? THEN active_power_total
          ELSE NULL
        END
      ) AS peak_power_today
    FROM pm2120_telemetry
    WHERE device_id = ?
      AND measured_at >= ?
      AND measured_at <= ?
    `,
    [
      todayStartWib,
      deviceId,
      from24HoursWib,
      nowWib,
    ]
  );

  const row = rows[0];

  return {
    averagePower24h: parseAggregateNumber(
      row?.average_power_24h ?? null
    ),
    peakPowerToday: parseAggregateNumber(
      row?.peak_power_today ?? null
    ),
    generatedAt: now.toISOString(),
  };
}



// ==========================================================
// PM2120 HISTORICAL TREND PARAMETERS
// SQL expressions are fixed constants. The API accepts only
// keys from this allowlist, so request values never become SQL.
// ==========================================================

export const PM2120_TREND_PARAMETERS = {
  "current.avg": {
    label: "Current Average",
    unit: "A",
    expression: `
      CASE
        WHEN current_l1 IS NOT NULL
          AND current_l2 IS NOT NULL
          AND current_l3 IS NOT NULL
        THEN (current_l1 + current_l2 + current_l3) / 3
        ELSE NULL
      END
    `,
  },
  "current.l1": {
    label: "Current L1",
    unit: "A",
    expression: "current_l1",
  },
  "current.l2": {
    label: "Current L2",
    unit: "A",
    expression: "current_l2",
  },
  "current.l3": {
    label: "Current L3",
    unit: "A",
    expression: "current_l3",
  },
  "current.neutral": {
    label: "Current Neutral",
    unit: "A",
    expression: "current_neutral",
  },
  "voltage.ln.avg": {
    label: "Voltage L-N Average",
    unit: "V",
    expression: `
      CASE
        WHEN voltage_l1n IS NOT NULL
          AND voltage_l2n IS NOT NULL
          AND voltage_l3n IS NOT NULL
        THEN (voltage_l1n + voltage_l2n + voltage_l3n) / 3
        ELSE NULL
      END
    `,
  },
  "voltage.ll.avg": {
    label: "Voltage L-L Average",
    unit: "V",
    expression: `
      CASE
        WHEN voltage_l12 IS NOT NULL
          AND voltage_l23 IS NOT NULL
          AND voltage_l31 IS NOT NULL
        THEN (voltage_l12 + voltage_l23 + voltage_l31) / 3
        ELSE NULL
      END
    `,
  },
  "voltage.l1n": {
    label: "Voltage L1-N",
    unit: "V",
    expression: "voltage_l1n",
  },
  "voltage.l2n": {
    label: "Voltage L2-N",
    unit: "V",
    expression: "voltage_l2n",
  },
  "voltage.l3n": {
    label: "Voltage L3-N",
    unit: "V",
    expression: "voltage_l3n",
  },
  "voltage.l12": {
    label: "Voltage L1-L2",
    unit: "V",
    expression: "voltage_l12",
  },
  "voltage.l23": {
    label: "Voltage L2-L3",
    unit: "V",
    expression: "voltage_l23",
  },
  "voltage.l31": {
    label: "Voltage L3-L1",
    unit: "V",
    expression: "voltage_l31",
  },
  "activePower.total": {
    label: "Active Power Total",
    unit: "W",
    expression: "active_power_total",
  },
  "activePower.l1": {
    label: "Active Power L1",
    unit: "W",
    expression: "active_power_l1",
  },
  "activePower.l2": {
    label: "Active Power L2",
    unit: "W",
    expression: "active_power_l2",
  },
  "activePower.l3": {
    label: "Active Power L3",
    unit: "W",
    expression: "active_power_l3",
  },
  activeEnergyTotal: {
    label: "Active Energy Total",
    unit: "kWh",
    expression: "active_energy_total",
  },
  frequency: {
    label: "Frequency",
    unit: "Hz",
    expression: "frequency_hz",
  },
  "truePowerFactor.total": {
    label: "True Power Factor Total",
    unit: "PF",
    expression: "true_pf_total",
  },
  "truePowerFactor.l1": {
    label: "True Power Factor L1",
    unit: "PF",
    expression: "true_pf_l1",
  },
  "truePowerFactor.l2": {
    label: "True Power Factor L2",
    unit: "PF",
    expression: "true_pf_l2",
  },
  "truePowerFactor.l3": {
    label: "True Power Factor L3",
    unit: "PF",
    expression: "true_pf_l3",
  },
} as const;

export type PM2120TrendParameter =
  keyof typeof PM2120_TREND_PARAMETERS;

interface PM2120TrendDbRow extends RowDataPacket {
  measured_at: string;
  value1: string | number | null;
  value2: string | number | null;
  sample_count: number | string;
}

interface PM2120TrendPeriodDbRow extends RowDataPacket {
  slot_index: number | string;
  measured_at: string;
  value: string | number | null;
  sample_count: number | string;
}

function addSecondsToWibSqlDateTime(
  value: string,
  seconds: number,
): string {
  // WIB date/time is stored as a timezone-naive MySQL DATETIME.
  // Treat its components as UTC only for arithmetic, then return the
  // same wall-clock components without applying a timezone conversion.
  const baseMs = Date.parse(`${value.replace(" ", "T")}Z`);

  if (!Number.isFinite(baseMs)) {
    return value;
  }

  return new Date(baseMs + seconds * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
}

async function loadPM2120TrendPeriod(
  deviceId: string,
  fromWib: string,
  toWib: string,
  expression: string,
  bucketSeconds: number,
): Promise<PM2120TrendPeriodDbRow[]> {
  const [rows] = await pool.execute<PM2120TrendPeriodDbRow[]>(
    `
    SELECT
      FLOOR(
        TIMESTAMPDIFF(SECOND, ?, measured_at) / ?
      ) AS slot_index,
      MIN(measured_at) AS measured_at,
      AVG(${expression}) AS value,
      COUNT(${expression}) AS sample_count
    FROM pm2120_telemetry
    WHERE device_id = ?
      AND measured_at >= ?
      AND measured_at <= ?
      AND (${expression}) IS NOT NULL
    GROUP BY slot_index
    ORDER BY slot_index ASC
    LIMIT 1500
    `,
    [
      fromWib,
      bucketSeconds,
      deviceId,
      fromWib,
      toWib,
    ],
  );

  return rows;
}

export async function getPM2120Trend(
  deviceId: string,
  fromWib: string,
  toWib: string,
  parameter1: PM2120TrendParameter,
  parameter2: PM2120TrendParameter,
  bucketSeconds: number,
  compareFromWib?: string,
  compareToWib?: string,
): Promise<{
  parameters: {
    first: {
      key: PM2120TrendParameter;
      label: string;
      unit: string;
    };
    second: {
      key: PM2120TrendParameter;
      label: string;
      unit: string;
    };
  };
  bucketSeconds: number;
  count: number;
  data: {
    timestamp: string;
    timestamp2?: string | null;
    value1: number | null;
    value2: number | null;
    sampleCount: number;
  }[];
}> {
  const first = PM2120_TREND_PARAMETERS[parameter1];
  const second = PM2120_TREND_PARAMETERS[parameter2];

  const safeBucketSeconds = Math.max(
    5,
    Math.min(Math.ceil(bucketSeconds / 5) * 5, 86_400),
  );

  // MODE 1: SAME PARAMETER, COMPARE TWO EQUAL-LENGTH TIME PERIODS.
  // Both periods are bucketed from their own start time. Matching bucket
  // indexes are joined so the two lines compare the same elapsed offsets.
  if (parameter1 === parameter2) {
    if (!compareFromWib || !compareToWib) {
      throw new Error(
        "A second time period is required when comparing the same PM2120 parameter.",
      );
    }

    const [period1Rows, period2Rows] = await Promise.all([
      loadPM2120TrendPeriod(
        deviceId,
        fromWib,
        toWib,
        first.expression,
        safeBucketSeconds,
      ),
      loadPM2120TrendPeriod(
        deviceId,
        compareFromWib,
        compareToWib,
        first.expression,
        safeBucketSeconds,
      ),
    ]);

    const buckets = new Map<
      number,
      {
        period1?: PM2120TrendPeriodDbRow;
        period2?: PM2120TrendPeriodDbRow;
      }
    >();

    for (const row of period1Rows) {
      const slotIndex = Number(row.slot_index);
      const bucket = buckets.get(slotIndex) ?? {};
      bucket.period1 = row;
      buckets.set(slotIndex, bucket);
    }

    for (const row of period2Rows) {
      const slotIndex = Number(row.slot_index);
      const bucket = buckets.get(slotIndex) ?? {};
      bucket.period2 = row;
      buckets.set(slotIndex, bucket);
    }

    const sortedSlotIndexes = [...buckets.keys()].sort((a, b) => a - b);

    const data = sortedSlotIndexes.map((slotIndex) => {
      const bucket = buckets.get(slotIndex);
      const period1Row = bucket?.period1;
      const period2Row = bucket?.period2;

      // Use the actual first-period timestamp when available. If that
      // bucket has no valid sample, preserve the elapsed-time position
      // using the expected timestamp derived from the first period start.
      const timestamp1 = period1Row?.measured_at ??
        addSecondsToWibSqlDateTime(
          fromWib,
          slotIndex * safeBucketSeconds,
        );

      return {
        timestamp: `${timestamp1.replace(" ", "T")}+07:00`,
        timestamp2: period2Row
          ? `${period2Row.measured_at.replace(" ", "T")}+07:00`
          : null,
        value1: period1Row
          ? parseAggregateNumber(period1Row.value)
          : null,
        value2: period2Row
          ? parseAggregateNumber(period2Row.value)
          : null,
        sampleCount:
          Number(period1Row?.sample_count ?? 0) +
          Number(period2Row?.sample_count ?? 0),
      };
    });

    return {
      parameters: {
        first: {
          key: parameter1,
          label: first.label,
          unit: first.unit,
        },
        second: {
          key: parameter2,
          label: second.label,
          unit: second.unit,
        },
      },
      bucketSeconds: safeBucketSeconds,
      count: data.length,
      data,
    };
  }

  // MODE 2: DIFFERENT PARAMETERS, KEEP THE EXISTING TWO-PARAMETER QUERY.
  const [rows] = await pool.execute<PM2120TrendDbRow[]>(
    `
    SELECT
      MIN(measured_at) AS measured_at,
      AVG(${first.expression}) AS value1,
      AVG(${second.expression}) AS value2,
      COUNT(*) AS sample_count
    FROM pm2120_telemetry
    WHERE device_id = ?
      AND measured_at >= ?
      AND measured_at <= ?
    GROUP BY FLOOR(
      TIMESTAMPDIFF(SECOND, ?, measured_at) / ?
    )
    ORDER BY MIN(measured_at) ASC
    LIMIT 1500
    `,
    [
      deviceId,
      fromWib,
      toWib,
      fromWib,
      safeBucketSeconds,
    ],
  );

  return {
    parameters: {
      first: {
        key: parameter1,
        label: first.label,
        unit: first.unit,
      },
      second: {
        key: parameter2,
        label: second.label,
        unit: second.unit,
      },
    },
    bucketSeconds: safeBucketSeconds,
    count: rows.length,
    data: rows.map((row) => ({
      timestamp: `${row.measured_at.replace(" ", "T")}+07:00`,
      value1: parseAggregateNumber(row.value1),
      value2: parseAggregateNumber(row.value2),
      sampleCount: Number(row.sample_count),
    })),
  };
}


// ==========================================================
// PM2120 ALERT EVENT HISTORY
// Persists alarm lifecycle and threshold/tariff changes.
// ==========================================================

export type PM2120AlertEventStatus =
  | "ACTIVE"
  | "ACKNOWLEDGED"
  | "RESOLVED"
  | "INFO";

export type PM2120AlertEventType =
  | "ALARM"
  | "SETTING_CHANGE";

export interface PM2120AlertEvent {
  id: number;
  deviceId: string;
  eventType: PM2120AlertEventType;
  alertKey: string | null;
  parameterKey: string;
  parameterLabel: string;
  phaseLabel: string | null;
  condition: "LOW" | "HIGH" | "CHANGED";
  actualValue: number | null;
  thresholdValue: number | null;
  previousValue: number | null;
  newValue: number | null;
  unit: string | null;
  message: string;
  status: PM2120AlertEventStatus;
  startedAt: string;
  lastSeenAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  changedBy: string | null;
  resolvedAt: string | null;
  durationSeconds: number;
}

interface PM2120AlertEventRow extends RowDataPacket {
  id: number;
  device_id: string;
  event_type: PM2120AlertEventType;
  alert_key: string | null;
  parameter_key: string;
  parameter_label: string;
  phase_label: string | null;
  condition_type: "LOW" | "HIGH" | "CHANGED";
  actual_value: string | number | null;
  threshold_value: string | number | null;
  previous_value: string | number | null;
  new_value: string | number | null;
  unit: string | null;
  message: string;
  status: PM2120AlertEventStatus;
  started_at: string;
  last_seen_at: string;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  changed_by: string | null;
  resolved_at: string | null;
  duration_seconds: number | string;
}

let alertEventsTablePromise: Promise<void> | null = null;

export async function ensurePM2120AlertEventsTable(): Promise<void> {
  if (!alertEventsTablePromise) {
    alertEventsTablePromise = pool.execute(`
      CREATE TABLE IF NOT EXISTS pm2120_alert_events (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        device_id VARCHAR(50) NOT NULL,
        event_type ENUM('ALARM', 'SETTING_CHANGE') NOT NULL DEFAULT 'ALARM',
        alert_key VARCHAR(160) DEFAULT NULL,
        parameter_key VARCHAR(80) NOT NULL,
        parameter_label VARCHAR(120) NOT NULL,
        phase_label VARCHAR(40) DEFAULT NULL,
        condition_type ENUM('LOW', 'HIGH', 'CHANGED') NOT NULL,
        actual_value DECIMAL(20, 6) DEFAULT NULL,
        threshold_value DECIMAL(20, 6) DEFAULT NULL,
        previous_value DECIMAL(20, 6) DEFAULT NULL,
        new_value DECIMAL(20, 6) DEFAULT NULL,
        unit VARCHAR(20) DEFAULT NULL,
        message VARCHAR(500) NOT NULL,
        status ENUM('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'INFO') NOT NULL DEFAULT 'ACTIVE',
        started_at DATETIME(3) NOT NULL,
        last_seen_at DATETIME(3) NOT NULL,
        acknowledged_at DATETIME(3) DEFAULT NULL,
        acknowledged_by VARCHAR(100) DEFAULT NULL,
        changed_by VARCHAR(120) DEFAULT NULL,
        resolved_at DATETIME(3) DEFAULT NULL,
        created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
          ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (id),
        KEY idx_pm2120_alert_device_status (device_id, status, started_at),
        KEY idx_pm2120_alert_started (started_at),
        KEY idx_pm2120_alert_type (event_type, status),
        KEY idx_pm2120_alert_key (device_id, alert_key, status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `).then(async () => {
      // Upgrade existing installations without dropping historical alert records.
      const [columns] = await pool.query<RowDataPacket[]>(
        "SHOW COLUMNS FROM pm2120_alert_events LIKE 'changed_by'"
      );
      if (columns.length === 0) {
        await pool.execute(
          "ALTER TABLE pm2120_alert_events ADD COLUMN changed_by VARCHAR(120) DEFAULT NULL AFTER acknowledged_by"
        );
      }
    }).catch((error: unknown) => {
      alertEventsTablePromise = null;
      throw error;
    });
  }

  await alertEventsTablePromise;
}

function alertDateToWib(value: string): string {
  if (value.includes("T")) return toMySQLDate(value);
  return value;
}

function mapPM2120AlertEvent(row: PM2120AlertEventRow): PM2120AlertEvent {
  const toNumber = (value: string | number | null): number | null => {
    if (value === null || value === undefined) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const toWibIso = (value: string | null): string | null =>
    value ? `${String(value).replace(" ", "T").replace(/Z$/, "")}+07:00` : null;

  return {
    id: Number(row.id),
    deviceId: row.device_id,
    eventType: row.event_type,
    alertKey: row.alert_key,
    parameterKey: row.parameter_key,
    parameterLabel: row.parameter_label,
    phaseLabel: row.phase_label,
    condition: row.condition_type,
    actualValue: toNumber(row.actual_value),
    thresholdValue: toNumber(row.threshold_value),
    previousValue: toNumber(row.previous_value),
    newValue: toNumber(row.new_value),
    unit: row.unit,
    message: row.message,
    status: row.status,
    startedAt: toWibIso(row.started_at) ?? "",
    lastSeenAt: toWibIso(row.last_seen_at) ?? "",
    acknowledgedAt: toWibIso(row.acknowledged_at),
    acknowledgedBy: row.acknowledged_by,
    changedBy: row.changed_by,
    resolvedAt: toWibIso(row.resolved_at),
    durationSeconds: Math.max(0, Number(row.duration_seconds ?? 0)),
  };
}

export interface PM2120AlertTransitionInput {
  deviceId: string;
  alertKey: string;
  parameterKey: string;
  parameterLabel: string;
  phaseLabel: string;
  condition: "LOW" | "HIGH";
  actualValue: number;
  thresholdValue: number;
  unit: string;
  message: string;
  active: boolean;
  timestamp: string;
}

export async function getOpenPM2120AlertEvents(
  deviceId: string
): Promise<Array<{ alertKey: string; status: "ACTIVE" | "ACKNOWLEDGED" }>> {
  await ensurePM2120AlertEventsTable();
  const [rows] = await pool.execute<
    (RowDataPacket & { alert_key: string; status: "ACTIVE" | "ACKNOWLEDGED" })[]
  >(
    `
    SELECT alert_key, status
    FROM pm2120_alert_events
    WHERE device_id = ?
      AND event_type = 'ALARM'
      AND status IN ('ACTIVE', 'ACKNOWLEDGED')
      AND alert_key IS NOT NULL
    `,
    [deviceId]
  );
  return rows.map((row) => ({
    alertKey: row.alert_key,
    status: row.status,
  }));
}

export async function recordPM2120AlertTransition(
  input: PM2120AlertTransitionInput
): Promise<PM2120AlertEvent | null> {
  await ensurePM2120AlertEventsTable();
  const timestamp = alertDateToWib(input.timestamp);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [openRows] = await connection.execute<PM2120AlertEventRow[]>(
      `
      SELECT
        id, device_id, event_type, alert_key, parameter_key,
        parameter_label, phase_label, condition_type, actual_value,
        threshold_value, previous_value, new_value, unit, message,
        status, started_at, last_seen_at, acknowledged_at,
        acknowledged_by, changed_by, resolved_at,
        CASE WHEN event_type = 'SETTING_CHANGE' THEN 0 ELSE TIMESTAMPDIFF(SECOND, started_at, COALESCE(resolved_at, NOW(3))) END AS duration_seconds
      FROM pm2120_alert_events
      WHERE device_id = ?
        AND alert_key = ?
        AND event_type = 'ALARM'
        AND status IN ('ACTIVE', 'ACKNOWLEDGED')
      ORDER BY id DESC
      LIMIT 1
      FOR UPDATE
      `,
      [input.deviceId, input.alertKey]
    );

    const existing = openRows[0];
    let eventId: number | null = existing ? Number(existing.id) : null;

    if (input.active) {
      if (existing) {
        await connection.execute(
          `
          UPDATE pm2120_alert_events
          SET actual_value = ?,
              threshold_value = ?,
              message = ?,
              last_seen_at = ?
          WHERE id = ?
          `,
          [
            input.actualValue,
            input.thresholdValue,
            input.message,
            timestamp,
            eventId,
          ]
        );
      } else {
        const [insertResult] = await connection.execute<ResultSetHeader>(
          `
          INSERT INTO pm2120_alert_events (
            device_id, event_type, alert_key, parameter_key,
            parameter_label, phase_label, condition_type,
            actual_value, threshold_value, unit, message, status,
            started_at, last_seen_at
          )
          VALUES (?, 'ALARM', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
          `,
          [
            input.deviceId,
            input.alertKey,
            input.parameterKey,
            input.parameterLabel,
            input.phaseLabel,
            input.condition,
            input.actualValue,
            input.thresholdValue,
            input.unit,
            input.message,
            timestamp,
            timestamp,
          ]
        );
        eventId = Number(insertResult.insertId);
      }
    } else if (existing) {
      await connection.execute(
        `
        UPDATE pm2120_alert_events
        SET last_seen_at = ?,
            resolved_at = ?,
            status = 'RESOLVED'
        WHERE id = ?
        `,
        [
          timestamp,
          timestamp,
          eventId,
        ]
      );
    }

    if (eventId === null) {
      await connection.commit();
      return null;
    }

    const [eventRows] = await connection.execute<PM2120AlertEventRow[]>(
      `
      SELECT
        id, device_id, event_type, alert_key, parameter_key,
        parameter_label, phase_label, condition_type, actual_value,
        threshold_value, previous_value, new_value, unit, message,
        status, started_at, last_seen_at, acknowledged_at,
        acknowledged_by, changed_by, resolved_at,
        CASE WHEN event_type = 'SETTING_CHANGE' THEN 0 ELSE TIMESTAMPDIFF(SECOND, started_at, COALESCE(resolved_at, NOW(3))) END AS duration_seconds
      FROM pm2120_alert_events
      WHERE id = ?
      LIMIT 1
      `,
      [eventId]
    );

    await connection.commit();
    return eventRows[0] ? mapPM2120AlertEvent(eventRows[0]) : null;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export interface PM2120AlertSettingChangeInput {
  parameterKey: string;
  parameterLabel: string;
  previousValue: number | null;
  newValue: number;
  unit: string;
}

export async function recordPM2120AlertSettingChanges(
  deviceId: string,
  changes: PM2120AlertSettingChangeInput[],
  timestamp: string,
  changedBy: string
): Promise<PM2120AlertEvent[]> {
  if (changes.length === 0) return [];
  await ensurePM2120AlertEventsTable();
  const sqlTimestamp = alertDateToWib(timestamp);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const ids: number[] = [];

    for (const change of changes) {
      const oldText = change.previousValue === null
        ? "belum diatur"
        : `${change.previousValue} ${change.unit}`;
      const message = `${change.parameterLabel} diubah dari ${oldText} menjadi ${change.newValue} ${change.unit}`;

      const [result] = await connection.execute<ResultSetHeader>(
        `
        INSERT INTO pm2120_alert_events (
          device_id, event_type, parameter_key, parameter_label,
          condition_type, previous_value, new_value, unit, message,
          changed_by, status, started_at, last_seen_at
        )
        VALUES (?, 'SETTING_CHANGE', ?, ?, 'CHANGED', ?, ?, ?, ?, ?, 'INFO', ?, ?)
        `,
        [
          deviceId,
          change.parameterKey,
          change.parameterLabel,
          change.previousValue,
          change.newValue,
          change.unit,
          message,
          changedBy.slice(0, 120),
          sqlTimestamp,
          sqlTimestamp,
        ]
      );
      ids.push(Number(result.insertId));
    }

    const placeholders = ids.map(() => "?").join(",");
    const [rows] = await connection.execute<PM2120AlertEventRow[]>(
      `
      SELECT
        id, device_id, event_type, alert_key, parameter_key,
        parameter_label, phase_label, condition_type, actual_value,
        threshold_value, previous_value, new_value, unit, message,
        status, started_at, last_seen_at, acknowledged_at,
        acknowledged_by, changed_by, resolved_at,
        0 AS duration_seconds
      FROM pm2120_alert_events
      WHERE id IN (${placeholders})
      ORDER BY id ASC
      `,
      ids
    );

    await connection.commit();
    return rows.map(mapPM2120AlertEvent);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export interface PM2120AlertEventFilters {
  deviceId?: string;
  status?: PM2120AlertEventStatus;
  eventType?: PM2120AlertEventType;
  search?: string;
  fromWib?: string;
  toWib?: string;
  page: number;
  pageSize: number;
}

export async function getPM2120AlertEvents(
  filters: PM2120AlertEventFilters
): Promise<{ data: PM2120AlertEvent[]; total: number }> {
  await ensurePM2120AlertEventsTable();

  const where: string[] = ["1 = 1"];
  const params: (string | number)[] = [];

  if (filters.deviceId) {
    where.push("device_id = ?");
    params.push(filters.deviceId);
  }
  if (filters.status) {
    where.push("status = ?");
    params.push(filters.status);
  }
  if (filters.eventType) {
    where.push("event_type = ?");
    params.push(filters.eventType);
  }
  if (filters.fromWib) {
    where.push("started_at >= ?");
    params.push(alertDateToWib(filters.fromWib));
  }
  if (filters.toWib) {
    where.push("started_at <= ?");
    params.push(alertDateToWib(filters.toWib));
  }
  if (filters.search) {
    where.push("(message LIKE ? OR parameter_label LIKE ? OR device_id LIKE ?)");
    const term = `%${filters.search}%`;
    params.push(term, term, term);
  }

  const whereSql = where.join(" AND ");
  const safePage = Math.max(1, Math.trunc(filters.page));
  const safePageSize = Math.min(100, Math.max(1, Math.trunc(filters.pageSize)));
  const offset = (safePage - 1) * safePageSize;

  const [countRows] = await pool.execute<
    (RowDataPacket & { total: number | string })[]
  >(
    `SELECT COUNT(*) AS total FROM pm2120_alert_events WHERE ${whereSql}`,
    params
  );

  const [rows] = await pool.execute<PM2120AlertEventRow[]>(
    `
    SELECT
      id, device_id, event_type, alert_key, parameter_key,
      parameter_label, phase_label, condition_type, actual_value,
      threshold_value, previous_value, new_value, unit, message,
      status, started_at, last_seen_at, acknowledged_at,
      acknowledged_by, changed_by, resolved_at,
      CASE WHEN event_type = 'SETTING_CHANGE' THEN 0 ELSE TIMESTAMPDIFF(SECOND, started_at, COALESCE(resolved_at, NOW(3))) END AS duration_seconds
    FROM pm2120_alert_events
    WHERE ${whereSql}
    ORDER BY started_at DESC, id DESC
    LIMIT ? OFFSET ?
    `,
    [...params, safePageSize, offset]
  );

  return {
    data: rows.map(mapPM2120AlertEvent),
    total: Number(countRows[0]?.total ?? 0),
  };
}

export interface PM2120AlertSummary {
  total: number;
  active: number;
  acknowledged: number;
  resolved: number;
  settingChanges: number;
}

export async function getPM2120AlertSummary(
  deviceId?: string
): Promise<PM2120AlertSummary> {
  await ensurePM2120AlertEventsTable();
  const where = deviceId ? "WHERE device_id = ?" : "";
  const params = deviceId ? [deviceId] : [];
  const [rows] = await pool.execute<
    (RowDataPacket & {
      total: number | string;
      active: number | string;
      acknowledged: number | string;
      resolved: number | string;
      setting_changes: number | string;
    })[]
  >(
    `
    SELECT
      COUNT(*) AS total,
      COALESCE(SUM(status = 'ACTIVE'), 0) AS active,
      COALESCE(SUM(status = 'ACKNOWLEDGED'), 0) AS acknowledged,
      COALESCE(SUM(status = 'RESOLVED'), 0) AS resolved,
      COALESCE(SUM(event_type = 'SETTING_CHANGE'), 0) AS setting_changes
    FROM pm2120_alert_events
    ${where}
    `,
    params
  );
  const row = rows[0];
  return {
    total: Number(row?.total ?? 0),
    active: Number(row?.active ?? 0),
    acknowledged: Number(row?.acknowledged ?? 0),
    resolved: Number(row?.resolved ?? 0),
    settingChanges: Number(row?.setting_changes ?? 0),
  };
}

export async function acknowledgePM2120AlertEvent(
  eventId: number,
  acknowledgedBy: string
): Promise<PM2120AlertEvent | null> {
  await ensurePM2120AlertEventsTable();
  const [result] = await pool.execute<ResultSetHeader>(
    `
    UPDATE pm2120_alert_events
    SET status = CASE WHEN status = 'ACTIVE' THEN 'ACKNOWLEDGED' ELSE status END,
        acknowledged_at = NOW(3),
        acknowledged_by = ?
    WHERE id = ?
      AND event_type = 'ALARM'
      AND status IN ('ACTIVE', 'RESOLVED')
      AND acknowledged_by IS NULL
    `,
    [acknowledgedBy.slice(0, 100), eventId]
  );

  if (result.affectedRows === 0) return null;

  const [rows] = await pool.execute<PM2120AlertEventRow[]>(
    `
    SELECT
      id, device_id, event_type, alert_key, parameter_key,
      parameter_label, phase_label, condition_type, actual_value,
      threshold_value, previous_value, new_value, unit, message,
      status, started_at, last_seen_at, acknowledged_at,
      acknowledged_by, changed_by, resolved_at,
      CASE WHEN event_type = 'SETTING_CHANGE' THEN 0 ELSE TIMESTAMPDIFF(SECOND, started_at, COALESCE(resolved_at, NOW(3))) END AS duration_seconds
    FROM pm2120_alert_events
    WHERE id = ?
    LIMIT 1
    `,
    [eventId]
  );

  return rows[0] ? mapPM2120AlertEvent(rows[0]) : null;
}
