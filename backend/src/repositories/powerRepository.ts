import type { RowDataPacket } from "mysql2";

import { pool } from "../config/database.js";

import type {
  PowerTelemetry,
} from "../schemas/power.schema.js";

export interface PowerHistoryRow extends RowDataPacket {
  id: number;
  device_id: string;
  phase: "R" | "S" | "T";
  voltage: string;
  current: string;
  active_power: string;
  energy: string;
  frequency: string;
  power_factor: string;
  measured_at: string;
  received_at: string;
}

function toMySQLDate(isoTimestamp: string): string {
  return new Date(isoTimestamp)
    .toISOString()
    .replace("T", " ")
    .replace("Z", "");
}

export async function savePowerTelemetry(
  data: PowerTelemetry
): Promise<void> {
  const electrical = data.electrical;

  await pool.execute(
    `
    INSERT INTO power_telemetry (
      device_id,
      phase,
      voltage,
      current,
      active_power,
      energy,
      frequency,
      power_factor,
      measured_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      data.deviceId,
      data.phase,
      electrical.voltage,
      electrical.current,
      electrical.activePower,
      electrical.energy,
      electrical.frequency,
      electrical.powerFactor,
      toMySQLDate(data.timestamp),
    ]
  );
}

export async function getPowerHistory(
  deviceId: string,
  limit = 100
) {
  const safeLimit = Math.min(
    Math.max(Math.trunc(limit), 1),
    1000
  );

  const [rows] = await pool.execute<PowerHistoryRow[]>(
    `
    SELECT *
    FROM (
      SELECT
        id,
        device_id,
        phase,
        voltage,
        current,
        active_power,
        energy,
        frequency,
        power_factor,
        measured_at,
        received_at
      FROM power_telemetry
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
    deviceId: row.device_id,
    phase: row.phase,
    electrical: {
      voltage: Number(row.voltage),
      current: Number(row.current),
      activePower: Number(row.active_power),
      energy: Number(row.energy),
      frequency: Number(row.frequency),
      powerFactor: Number(row.power_factor),
    },
    timestamp: `${row.measured_at.replace(" ", "T")}Z`,
    receivedAt: `${row.received_at.replace(" ", "T")}Z`,
  }));
}