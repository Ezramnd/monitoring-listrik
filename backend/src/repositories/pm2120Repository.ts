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

      true_pf_l1,
      true_pf_l2,
      true_pf_l3,
      true_pf_total,

      measured_at

    )

    VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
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