import type {
  MotorTelemetry,
} from "../schemas/motor.schema.js";

import { env } from "../config/env.js";

export type TelemetryRejectReason =
  | "INVALID_TIMESTAMP"
  | "STALE_TELEMETRY"
  | "FUTURE_TELEMETRY"
  | "DUPLICATE_TELEMETRY"
  | "OUT_OF_ORDER";

export type TelemetryValidationResult =
  | {
      valid: true;
      reason: null;
    }
  | {
      valid: false;
      reason: TelemetryRejectReason;
    };

interface LastTelemetryRecord {
  timestampMs: number;
  fingerprint: string;
}

const lastTelemetry = new Map<
  string,
  LastTelemetryRecord
>();

function createFingerprint(
  data: MotorTelemetry
): string {
  return JSON.stringify(data);
}

export function validateTelemetry(
  data: MotorTelemetry
): TelemetryValidationResult {
  const timestampMs = Date.parse(data.timestamp);

  if (!Number.isFinite(timestampMs)) {
    return {
      valid: false,
      reason: "INVALID_TIMESTAMP",
    };
  }

  const now = Date.now();
  const age = now - timestampMs;

  if (age > env.telemetryMaxAgeMs) {
    return {
      valid: false,
      reason: "STALE_TELEMETRY",
    };
  }

  if (age < -env.telemetryFutureToleranceMs) {
    return {
      valid: false,
      reason: "FUTURE_TELEMETRY",
    };
  }

  const previous = lastTelemetry.get(data.deviceId);

  const fingerprint = createFingerprint(data);

  if (previous) {
    if (
      timestampMs === previous.timestampMs &&
      fingerprint === previous.fingerprint
    ) {
      return {
        valid: false,
        reason: "DUPLICATE_TELEMETRY",
      };
    }

    if (timestampMs <= previous.timestampMs) {
      return {
        valid: false,
        reason: "OUT_OF_ORDER",
      };
    }
  }

  return {
    valid: true,
    reason: null,
  };
}

export function recordAcceptedTelemetry(
  data: MotorTelemetry
): void {
  lastTelemetry.set(data.deviceId, {
    timestampMs: Date.parse(data.timestamp),
    fingerprint: createFingerprint(data),
  });
}