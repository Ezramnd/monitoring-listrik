import { z } from "zod";

export const pm2120TelemetrySchema = z.object({
  recordId: z.string().min(1).max(100).optional(),

  deviceId: z.string().min(1).max(50),

  timestamp: z.string().datetime({
    offset: true,
  }),

  measurementType: z.literal("THREE_PHASE"),

  electrical: z.object({

    voltage: z.object({
      l1n: z.number().finite().nonnegative(),
      l2n: z.number().finite().nonnegative(),
      l3n: z.number().finite().nonnegative(),

      l12: z.number().finite().nonnegative(),
      l23: z.number().finite().nonnegative(),
      l31: z.number().finite().nonnegative(),
    }),

    current: z.object({
      l1: z.number().finite().nonnegative(),
      l2: z.number().finite().nonnegative(),
      l3: z.number().finite().nonnegative(),
      neutral: z.number().finite().nonnegative(),
    }),

    activePower: z.object({
      l1: z.number().finite(),
      l2: z.number().finite(),
      l3: z.number().finite(),
      total: z.number().finite(),
    }),

    activeEnergyTotal:
      z.number().finite().nonnegative(),

    truePowerFactor: z.object({
      l1: z.number().finite().min(-1).max(1),
      l2: z.number().finite().min(-1).max(1),
      l3: z.number().finite().min(-1).max(1),
      total: z.number().finite().min(-1).max(1),
    }),

  }),
});

export type PM2120Telemetry = z.infer<
  typeof pm2120TelemetrySchema
>;