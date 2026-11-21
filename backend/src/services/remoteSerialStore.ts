import {
  getCurrentWIBTimestamp,
} from "./pm2120Store.js";


export type RemoteSerialLevel =
  | "INFO"
  | "WARNING"
  | "ERROR"
  | "DEBUG";


export type RemoteDeviceStatus =
  | "online"
  | "offline";


export interface RemoteSerialLog {

  deviceId: string;

  level: RemoteSerialLevel;

  timestamp: string;

  receivedAt: string;

  message: string;

  uptimeMs?: number;

}


export interface RemoteSerialDevice {

  deviceId: string;

  status: RemoteDeviceStatus;

  lastSeenAt: string;

  uptimeMs?: number;

}


const remoteDevices = new Map<
  string,
  RemoteSerialDevice
>();


// ==========================================================
// UPDATE DEVICE STATUS
// ==========================================================

export function updateRemoteSerialDevice(
  deviceId: string,
  status: RemoteDeviceStatus,
  uptimeMs?: number
): RemoteSerialDevice {

  const device: RemoteSerialDevice = {

    deviceId,

    status,

    lastSeenAt: getCurrentWIBTimestamp(),

    ...(typeof uptimeMs === "number"
      ? { uptimeMs }
      : {}),

  };

  remoteDevices.set(
    deviceId,
    device
  );

  return device;
}


// ==========================================================
// RECORD LIVE LOG
// ==========================================================

export function recordRemoteSerialLog(
  input: {
    deviceId: string;
    level: RemoteSerialLevel;
    message: string;
    timestamp?: string;
    uptimeMs?: number;
  }
): RemoteSerialLog {

  const receivedAt = getCurrentWIBTimestamp();

  const validTimestamp =
    typeof input.timestamp === "string" &&
    input.timestamp.endsWith("+07:00") &&
    Number.isFinite(Date.parse(input.timestamp));

  updateRemoteSerialDevice(
    input.deviceId,
    "online",
    input.uptimeMs
  );

  return {

    deviceId: input.deviceId,

    level: input.level,

    timestamp: validTimestamp
      ? input.timestamp!
      : receivedAt,

    receivedAt,

    message: input.message,

    ...(typeof input.uptimeMs === "number"
      ? { uptimeMs: input.uptimeMs }
      : {}),

  };
}


// ==========================================================
// GET DEVICE LIST
// ==========================================================

export function getRemoteSerialDevices():
  RemoteSerialDevice[] {

  return [...remoteDevices.values()];

}


// ==========================================================
// GET ONE DEVICE
// ==========================================================

export function getRemoteSerialDevice(
  deviceId: string
): RemoteSerialDevice | null {

  return remoteDevices.get(deviceId) ?? null;

}