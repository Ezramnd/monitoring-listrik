import type {
  PowerTelemetry,
} from "../schemas/power.schema.js";

export interface StoredPowerData {
  telemetry: PowerTelemetry;
  receivedAt: string;
}

const latestPowerData = new Map<
  string,
  StoredPowerData
>();

export function updatePowerData(
  data: PowerTelemetry
): StoredPowerData {
  const stored: StoredPowerData = {
    telemetry: data,
    receivedAt: new Date().toISOString(),
  };

  const previous = latestPowerData.get(data.deviceId);
  // Replay must not replace a newer live measurement.
  if (previous && Date.parse(data.timestamp) < Date.parse(previous.telemetry.timestamp)) {
    return previous;
  }
  latestPowerData.set(data.deviceId, stored);
  return stored;
}

export function getPowerData(
  deviceId: string
): StoredPowerData | null {
  return latestPowerData.get(deviceId) ?? null;
}

export function getAllPowerData(): StoredPowerData[] {
  return [...latestPowerData.values()];
}