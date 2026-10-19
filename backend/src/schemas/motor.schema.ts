import { z } from "zod";

export const motorStateSchema = z.enum([
  "OFF",
  "STARTING_STAR",
  "TRANSITION",
  "RUNNING_DELTA",
  "FAULT",
  "UNKNOWN",
]);

export const motorTelemetrySchema = z.object({
  deviceId: z.string().min(1),

  timestamp: z.string().datetime({ offset: true }),

  motorState: motorStateSchema,

  electrical: z.object({
    voltage: z.object({
      rs: z.number().finite(),
      st: z.number().finite(),
      tr: z.number().finite(),
    }),

    current: z.object({
      r: z.number().finite().nonnegative(),
      s: z.number().finite().nonnegative(),
      t: z.number().finite().nonnegative(),
    }),

    activePower: z.number().finite(),
    powerFactor: z.number().finite().min(-1).max(1),
    frequency: z.number().finite().nonnegative(),
  }),

  contactors: z.object({
    main: z.boolean(),
    star: z.boolean(),
    delta: z.boolean(),
  }),
});

export type MotorTelemetry = z.infer<
  typeof motorTelemetrySchema
>;