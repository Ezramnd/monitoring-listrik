import type { MotorTelemetry } from "../schemas/motor.schema.js";

export interface StoredMotorData {
  telemetry: MotorTelemetry;
  receivedAt: string;
}

const motorData = new Map<string, StoredMotorData>();

export function updateMotorData(
  telemetry: MotorTelemetry
): StoredMotorData {
  const stored: StoredMotorData = {
    telemetry,
    receivedAt: new Date().toISOString(),
  };

  motorData.set(telemetry.deviceId, stored);

  return stored;
}

export function getMotorData(deviceId: string) {
  return motorData.get(deviceId) ?? null;
}

export function getAllMotorData() {
  return Array.from(motorData.values());
}