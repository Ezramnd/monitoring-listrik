import { randomUUID } from "node:crypto";

import type {
  MotorTelemetry,
} from "../schemas/motor.schema.js";

import type {
  MotorEvent,
  MotorEventSeverity,
  MotorEventType,
} from "../types/motorEvent.js";

import {
  addMotorEvent,
} from "./motorEventStore.js";

interface MotorSnapshot {
  motorState: MotorTelemetry["motorState"];
  contactors: MotorTelemetry["contactors"];
}

const previousMotorState = new Map<
  string,
  MotorSnapshot
>();

function createEvent(
  data: MotorTelemetry,
  eventType: MotorEventType,
  severity: MotorEventSeverity,
  message: string,
  previousState: MotorTelemetry["motorState"] | null
): MotorEvent {
  return {
    id: randomUUID(),

    deviceId: data.deviceId,

    eventType,

    severity,

    message,

    previousState,

    currentState: data.motorState,

    timestamp: new Date().toISOString(),
  };
}

function contactorsChanged(
  previous: MotorSnapshot["contactors"],
  current: MotorTelemetry["contactors"]
): boolean {
  return (
    previous.main !== current.main ||
    previous.star !== current.star ||
    previous.delta !== current.delta
  );
}

function getContactorDescription(
  contactors: MotorTelemetry["contactors"]
): string {
  return [
    `Main=${contactors.main ? "ON" : "OFF"}`,
    `Star=${contactors.star ? "ON" : "OFF"}`,
    `Delta=${contactors.delta ? "ON" : "OFF"}`,
  ].join(", ");
}

function getAnomaly(
  data: MotorTelemetry
): {
  eventType: MotorEventType;
  severity: MotorEventSeverity;
  message: string;
} | null {
  const {
    main,
    star,
    delta,
  } = data.contactors;

  if (star && delta) {
    return {
      eventType: "CONTACTOR_ANOMALY",
      severity: "CRITICAL",
      message:
        "Star and Delta contactors are active simultaneously.",
    };
  }

  if ((star || delta) && !main) {
    return {
      eventType: "CONTACTOR_ANOMALY",
      severity: "CRITICAL",
      message:
        "Star or Delta contactor is active while Main is OFF.",
    };
  }

  if (
    data.motorState === "RUNNING_DELTA" &&
    (!main || star || !delta)
  ) {
    return {
      eventType: "MOTOR_STATE_MISMATCH",
      severity: "WARNING",
      message:
        "Motor reports RUNNING_DELTA but contactor configuration does not match.",
    };
  }

  if (
    data.motorState === "STARTING_STAR" &&
    (!main || !star || delta)
  ) {
    return {
      eventType: "MOTOR_STATE_MISMATCH",
      severity: "WARNING",
      message:
        "Motor reports STARTING_STAR but contactor configuration does not match.",
    };
  }

  if (
    data.motorState === "OFF" &&
    (main || star || delta)
  ) {
    return {
      eventType: "MOTOR_STATE_MISMATCH",
      severity: "WARNING",
      message:
        "Motor reports OFF while contactors remain active.",
    };
  }

  return null;
}

export function processMotorEvents(
  data: MotorTelemetry
): MotorEvent[] {
  const previous = previousMotorState.get(
    data.deviceId
  );

  const newEvents: MotorEvent[] = [];

  // 1. Deteksi perubahan status motor
  if (
    previous &&
    previous.motorState !== data.motorState
  ) {
    newEvents.push(
      createEvent(
        data,
        "MOTOR_STATE_CHANGED",
        data.motorState === "FAULT"
          ? "CRITICAL"
          : "INFO",
        `Motor state changed: ${previous.motorState} → ${data.motorState}`,
        previous.motorState
      )
    );
  }

  // 2. Deteksi perubahan kontaktor
  if (
    previous &&
    contactorsChanged(
      previous.contactors,
      data.contactors
    )
  ) {
    newEvents.push(
      createEvent(
        data,
        "CONTACTOR_STATE_CHANGED",
        "INFO",
        `Contactor state changed: ${getContactorDescription(data.contactors)}`,
        previous.motorState
      )
    );
  }

  // 3. Deteksi anomali kontaktor
  const anomaly = getAnomaly(data);

  if (anomaly) {
    newEvents.push(
      createEvent(
        data,
        anomaly.eventType,
        anomaly.severity,
        anomaly.message,
        previous?.motorState ?? null
      )
    );
  }

  // 4. Simpan snapshot terbaru
  previousMotorState.set(data.deviceId, {
    motorState: data.motorState,
    contactors: {
      ...data.contactors,
    },
  });

  // 5. Simpan event
  for (const event of newEvents) {
    addMotorEvent(event);
  }

  return newEvents;
}