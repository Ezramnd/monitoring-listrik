export type MotorState =
  | "OFF"
  | "STARTING_STAR"
  | "TRANSITION"
  | "RUNNING_DELTA"
  | "FAULT"
  | "UNKNOWN";

export interface ThreePhaseVoltage {
  rs: number;
  st: number;
  tr: number;
}

export interface ThreePhaseCurrent {
  r: number;
  s: number;
  t: number;
}

export interface ContactorState {
  main: boolean;
  star: boolean;
  delta: boolean;
}

export interface ElectricalMeasurements {
  voltage: ThreePhaseVoltage;
  current: ThreePhaseCurrent;
  activePower: number;
  powerFactor: number;
  frequency: number;
}

export interface MotorMonitoringData {
  deviceId: string;
  timestamp: string;
  motorState: MotorState;
  electrical: ElectricalMeasurements;
  contactors: ContactorState;
}

export interface MotorChartData {
  timestamp: string;

  voltage: {
    rs: number;
    st: number;
    tr: number;
  };

  current: {
    r: number;
    s: number;
    t: number;
  };

  activePower: number;
}

export type DataSource = "realtime" | "simulation";

export type DeviceConnectionStatus =
  | "ONLINE"
  | "OFFLINE"
  | "UNKNOWN";

export interface MotorConnectionInfo {
  backendConnected: boolean;
  deviceStatus: DeviceConnectionStatus;
  lastSeen: string | null;
}

export interface StoredMotorData {
  telemetry: MotorMonitoringData;
  receivedAt: string;
}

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