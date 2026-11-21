import type {
  PM2120Telemetry,
} from "../schemas/pm2120.schema.js";

export interface StoredPM2120Data {
  telemetry: PM2120Telemetry;
  receivedAt: string;
}

const latestPM2120Data = new Map<
  string,
  StoredPM2120Data
>();

export function updatePM2120Data(
  data: PM2120Telemetry
): StoredPM2120Data {

  const previous = latestPM2120Data.get(
    data.deviceId
  );

  // Hindari data lama menimpa data terbaru.
  if (
    previous &&
    Date.parse(data.timestamp) <
      Date.parse(previous.telemetry.timestamp)
  ) {
    return previous;
  }

  const stored: StoredPM2120Data = {
    telemetry: data,
    receivedAt: getCurrentWIBTimestamp(),
  };

  latestPM2120Data.set(
    data.deviceId,
    stored
  );

  return stored;
}

export function getCurrentWIBTimestamp(): string {

    const parts = new Intl.DateTimeFormat(
      "en-CA",
      {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }
    ).formatToParts(new Date());

    const get = (type: string) =>
      parts.find(part => part.type === type)?.value ?? "00";

    return (
      `${get("year")}-${get("month")}-${get("day")}T` +
      `${get("hour")}:${get("minute")}:${get("second")}+07:00`
    );
  }

export function getPM2120Data(
  deviceId: string
): StoredPM2120Data | null {

  return latestPM2120Data.get(deviceId) ?? null;
}

export function getAllPM2120Data():
  StoredPM2120Data[] {

  return [...latestPM2120Data.values()];
}