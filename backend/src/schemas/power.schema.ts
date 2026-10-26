import { z } from "zod";

export const powerTelemetrySchema = z.object({
  recordId: z.string().min(1).max(100).optional(),
  deviceId: z.string().min(1),

  timestamp: z.string().datetime({
    offset: true,
  }),

  measurementType: z.literal("SINGLE_PHASE"),

  phase: z.enum(["R", "S", "T"]),

  electrical: z.object({
    voltage: z.number().finite().nonnegative(),
    current: z.number().finite().nonnegative(),
    activePower: z.number().finite().nonnegative(),
    energy: z.number().finite().nonnegative(),
    frequency: z.number().finite().nonnegative(),
    powerFactor: z.number().finite().min(0).max(1),
  }),
});

export type PowerTelemetry = z.infer<
  typeof powerTelemetrySchema
>;