import type { RowDataPacket } from "mysql2";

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
