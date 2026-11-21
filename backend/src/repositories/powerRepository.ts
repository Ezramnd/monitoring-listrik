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
      record_id,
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
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)

    ON DUPLICATE KEY UPDATE
      record_id = record_id
    `,
    [
      data.recordId ?? null,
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
    timestamp: `${row.measured_at.replace(" ", "T")}+07:00`,
    receivedAt: `${row.received_at.replace(" ", "T")}+07:00`,
  }));
}

export type ChartRange = "1h" | "24h" | "7d" | "30d";

interface ChartConfig {
  seconds: number;
  bucketSeconds: number;
}

const CHART_CONFIG: Record<ChartRange, ChartConfig> = {
  "1h": {
    seconds: 3600,
    bucketSeconds: 10,
  },
  "24h": {
    seconds: 86400,
    bucketSeconds: 60,
  },
  "7d": {
    seconds: 604800,
    bucketSeconds: 600,
  },
  "30d": {
    seconds: 2592000,
    bucketSeconds: 3600,
  },
};

export interface PowerChartPoint {
  timestamp: string;
  voltage: number;
  current: number;
  activePower: number;
  frequency: number;
  powerFactor: number;
}

interface PowerChartRow extends RowDataPacket {
  bucket_time: number;
  voltage: string | number;
  current: string | number;
  active_power: string | number;
  frequency: string | number;
  power_factor: string | number;
}

export async function getPowerChart(
  deviceId: string,
  range: ChartRange
): Promise<PowerChartPoint[]> {
  const config = CHART_CONFIG[range];

  const [rows] = await pool.execute<PowerChartRow[]>(
    `
    SELECT
      FLOOR(
        UNIX_TIMESTAMP(measured_at) / ?
      ) * ? AS bucket_time,

      AVG(voltage) AS voltage,
      AVG(current) AS current,
      AVG(active_power) AS active_power,
      AVG(frequency) AS frequency,
      AVG(power_factor) AS power_factor

    FROM power_telemetry

    WHERE device_id = ?
      AND measured_at >= UTC_TIMESTAMP(3)
        - INTERVAL ${config.seconds} SECOND
      AND measured_at <= UTC_TIMESTAMP(3)

    GROUP BY bucket_time
    ORDER BY bucket_time ASC
    `,
    [
      config.bucketSeconds,
      config.bucketSeconds,
      deviceId,
    ]
  );

  return rows.map((row) => ({
    timestamp: new Date(
      Number(row.bucket_time) * 1000
    ).toISOString(),

    voltage: Number(row.voltage),
    current: Number(row.current),
    activePower: Number(row.active_power),
    frequency: Number(row.frequency),
    powerFactor: Number(row.power_factor),
  }));
}