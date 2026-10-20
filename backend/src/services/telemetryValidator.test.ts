import assert from "node:assert/strict";
import test from "node:test";

import {
  validateTelemetry,
  recordAcceptedTelemetry,
} from "./telemetryValidator.js";

import type {
  MotorTelemetry,
} from "../schemas/motor.schema.js";

function createTelemetry(
  deviceId: string,
  timestamp: string
): MotorTelemetry {
  return {
    deviceId,
    timestamp,
    motorState: "RUNNING_DELTA",

    electrical: {
      voltage: {
        rs: 380,
        st: 381,
        tr: 379,
      },

      current: {
        r: 12,
        s: 12.2,
        t: 12.1,
      },

      activePower: 7.2,
      powerFactor: 0.86,
      frequency: 50,
    },

    contactors: {
      main: true,
      star: false,
      delta: true,
    },
  };
}

test("accepts valid telemetry", () => {
  const telemetry = createTelemetry(
    "TEST-VALID",
    new Date().toISOString()
  );

  const result = validateTelemetry(telemetry);

  assert.equal(result.valid, true);
});

test("rejects duplicate telemetry", () => {
  const telemetry = createTelemetry(
    "TEST-DUPLICATE",
    new Date().toISOString()
  );

  recordAcceptedTelemetry(telemetry);

  const result = validateTelemetry(telemetry);

  assert.deepEqual(result, {
    valid: false,
    reason: "DUPLICATE_TELEMETRY",
  });
});

test("rejects out-of-order telemetry", () => {
  const now = Date.now();

  const newer = createTelemetry(
    "TEST-ORDER",
    new Date(now).toISOString()
  );

  const older = createTelemetry(
    "TEST-ORDER",
    new Date(now - 1000).toISOString()
  );

  recordAcceptedTelemetry(newer);

  const result = validateTelemetry(older);

  assert.deepEqual(result, {
    valid: false,
    reason: "OUT_OF_ORDER",
  });
});

test("rejects stale telemetry", () => {
  const telemetry = createTelemetry(
    "TEST-STALE",
    new Date(Date.now() - 60000).toISOString()
  );

  const result = validateTelemetry(telemetry);

  assert.deepEqual(result, {
    valid: false,
    reason: "STALE_TELEMETRY",
  });
});

test("rejects future telemetry", () => {
  const telemetry = createTelemetry(
    "TEST-FUTURE",
    new Date(Date.now() + 60000).toISOString()
  );

  const result = validateTelemetry(telemetry);

  assert.deepEqual(result, {
    valid: false,
    reason: "FUTURE_TELEMETRY",
  });
});