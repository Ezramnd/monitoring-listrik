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

  return new Date(isoTimestamp)
    .toISOString()
    .replace("T", " ")
    .replace("Z", "");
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
  limit = 100
) {

  const safeLimit = Math.min(
    Math.max(Math.trunc(limit), 1),
    1000
  );

  const [rows] = await pool.execute<
    PM2120HistoryRow[]
  >(
    `
    SELECT *
    FROM (
      SELECT *
      FROM pm2120_telemetry

      WHERE device_id = ?

      ORDER BY measured_at DESC, id DESC

      LIMIT ${safeLimit}

    ) AS recent

    ORDER BY measured_at ASC, id ASC
    `,
    [deviceId]
  );

  return rows.map((row) => ({

    id: row.id,
    recordId: row.record_id,
    deviceId: row.device_id,

    timestamp:
      `${row.measured_at.replace(" ", "T")}Z`,

    receivedAt:
      `${row.received_at.replace(" ", "T")}Z`,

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