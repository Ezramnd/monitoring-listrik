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

// ==========================================
// Historical Power Monitoring
// ==========================================

export type ChartRange =
  | "1h"
  | "24h"
  | "7d"
  | "30d";

export interface HistoricalChartPoint {
  timestamp: string;
  voltage: number;
  current: number;
  activePower: number;
  frequency: number;
  powerFactor: number;
}

export interface PowerChartResponse {
  deviceId: string;
  range: ChartRange;
  count: number;
  data: HistoricalChartPoint[];
}

// ==========================================
// Power History Table
// ==========================================

export interface PowerHistoryRecord {
  id: number;
  deviceId: string;
  phase: "R" | "S" | "T";
  timestamp: string;
  receivedAt: string;
  electrical: SinglePhaseElectrical;
}

export interface PowerHistoryTableResponse {
  deviceId: string;
  count: number;
  data: PowerHistoryRecord[];
}