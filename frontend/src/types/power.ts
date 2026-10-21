export interface SinglePhaseElectrical {
  voltage: number;
  current: number;
  activePower: number;
  energy: number;
  frequency: number;
  powerFactor: number;
}

export interface PowerTelemetry {
  deviceId: string;
  timestamp: string;
  measurementType: "SINGLE_PHASE";
  phase: "R" | "S" | "T";
  electrical: SinglePhaseElectrical;
}

export interface StoredPowerData {
  telemetry: PowerTelemetry;
  receivedAt: string;
}

export interface PowerChartPoint {
  timestamp: string;
  voltage: number;
  current: number;
  activePower: number;
}