import type { RowDataPacket } from "mysql2";

import { pool } from "../config/database.js";

import type {
  PM2120Telemetry,
} from "../schemas/pm2120.schema.js";



interface PM2120HistoryRow extends RowDataPacket {
  id: number;
  record_id: string | null;
  device_id: string;

  voltage_l1n: string;
  voltage_l2n: string;
  voltage_l3n: string;

  voltage_l12: string;
  voltage_l23: string;
  voltage_l31: string;

  current_l1: string;
  current_l2: string;
  current_l3: string;
  current_neutral: string;

  active_power_l1: string;
  active_power_l2: string;
  active_power_l3: string;
  active_power_total: string;

  active_energy_total: string;

  true_pf_l1: string;
  true_pf_l2: string;
  true_pf_l3: string;
  true_pf_total: string;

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
        l1n: Number(row.voltage_l1n),
        l2n: Number(row.voltage_l2n),
        l3n: Number(row.voltage_l3n),

        l12: Number(row.voltage_l12),
        l23: Number(row.voltage_l23),
        l31: Number(row.voltage_l31),
      },

      current: {
        l1: Number(row.current_l1),
        l2: Number(row.current_l2),
        l3: Number(row.current_l3),
        neutral: Number(row.current_neutral),
      },

      activePower: {
        l1: Number(row.active_power_l1),
        l2: Number(row.active_power_l2),
        l3: Number(row.active_power_l3),
        total: Number(row.active_power_total),
      },

      activeEnergyTotal:
        Number(row.active_energy_total),

      truePowerFactor: {
        l1: Number(row.true_pf_l1),
        l2: Number(row.true_pf_l2),
        l3: Number(row.true_pf_l3),
        total: Number(row.true_pf_total),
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