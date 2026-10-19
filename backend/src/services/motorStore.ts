import type { MotorTelemetry } from "../schemas/motor.schema.js";

const motorData = new Map<string, MotorTelemetry>();

export function updateMotorData(data: MotorTelemetry) {
  motorData.set(data.deviceId, data);
}

export function getMotorData(deviceId: string) {
  return motorData.get(deviceId) ?? null;
}

export function getAllMotorData() {
  return Array.from(motorData.values());
}