import type { MotorTelemetry } from "../schemas/motor.schema.js";

export type MotorState = MotorTelemetry["motorState"];

export type MotorEventType =
  | "MOTOR_STATE_CHANGED"
  | "CONTACTOR_STATE_CHANGED"
  | "CONTACTOR_ANOMALY"
  | "MOTOR_STATE_MISMATCH";

export type MotorEventSeverity =
  | "INFO"
  | "WARNING"
  | "CRITICAL";

export interface MotorEvent {
  id: string;

  deviceId: string;

  eventType: MotorEventType;

  severity: MotorEventSeverity;

  message: string;

  previousState: MotorState | null;

  currentState: MotorState;

  timestamp: string;
}