import type {
  MotorEvent,
} from "../types/motorEvent.js";

const MAX_EVENTS = 500;

const events: MotorEvent[] = [];

export function addMotorEvent(
  event: MotorEvent
): void {
  events.unshift(event);

  if (events.length > MAX_EVENTS) {
    events.length = MAX_EVENTS;
  }
}

export function getMotorEvents(
  deviceId?: string,
  limit = 100
): MotorEvent[] {
  const filtered = deviceId
    ? events.filter(
        (event) => event.deviceId === deviceId
      )
    : events;

  return filtered.slice(0, limit);
}

export function getMotorEventById(
  eventId: string
): MotorEvent | null {
  return (
    events.find(
      (event) => event.id === eventId
    ) ?? null
  );
}