import type { MotorMonitoringData } from "@/types/motor";

export const mockMotorData: MotorMonitoringData = {
  deviceId: "MOTOR-001",

  timestamp: new Date().toISOString(),

  motorState: "RUNNING_DELTA",

  electrical: {
    voltage: {
      rs: 380.5,
      st: 381.2,
      tr: 379.8,
    },

    current: {
      r: 12.5,
      s: 12.3,
      t: 12.7,
    },

    activePower: 7.2,
    powerFactor: 0.86,
    frequency: 50.0,
  },

  contactors: {
    main: true,
    star: false,
    delta: true,
  },
};