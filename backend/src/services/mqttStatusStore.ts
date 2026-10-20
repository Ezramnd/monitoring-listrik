export type MqttConnectionState =
  | "CONNECTED"
  | "CONNECTING"
  | "RECONNECTING"
  | "DISCONNECTED";

export interface MqttConnectionStatus {
  state: MqttConnectionState;
  connected: boolean;
  lastConnectedAt: string | null;
  lastDisconnectedAt: string | null;
}

let mqttStatus: MqttConnectionStatus = {
  state: "CONNECTING",
  connected: false,
  lastConnectedAt: null,
  lastDisconnectedAt: null,
};

export function getMqttStatus(): MqttConnectionStatus {
  return { ...mqttStatus };
}

export function setMqttStatus(
  state: MqttConnectionState
): MqttConnectionStatus {
  const now = new Date().toISOString();

  mqttStatus = {
    ...mqttStatus,
    state,
    connected: state === "CONNECTED",
  };

  if (state === "CONNECTED") {
    mqttStatus.lastConnectedAt = now;
  }

  if (state === "DISCONNECTED") {
    mqttStatus.lastDisconnectedAt = now;
  }

  return getMqttStatus();
}