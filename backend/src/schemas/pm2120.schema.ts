
import { z } from "zod";

// ==========================================================
// PM2120 REALTIME TELEMETRY SCHEMA
// Nilai parameter boleh berupa angka atau null.
// ==========================================================

const nullableNonNegative = z
  .number()
  .finite()
  .nonnegative()
  .nullable();

const nullableFinite = z
  .number()
  .finite()
  .nullable();

const nullablePowerFactor = z
  .number()
  .finite()
  .min(-1)
  .max(1)
  .nullable();


export const pm2120TelemetrySchema = z.object({

  recordId: z.string().min(1).max(100).optional(),

  deviceId: z.string().min(1).max(50),

  timestamp: z.string()
    .datetime({ offset: true })
    .refine(
      value => value.endsWith("+07:00"),
      {
        message: "Timestamp harus menggunakan WIB (+07:00)",
      }
    ),

  measurementType: z.literal("THREE_PHASE"),

  electrical: z.object({

    // Voltage
    voltage: z.object({
      l1n: nullableNonNegative,
      l2n: nullableNonNegative,
      l3n: nullableNonNegative,

      l12: nullableNonNegative,
      l23: nullableNonNegative,
      l31: nullableNonNegative,
    }),

    // Current
    current: z.object({
      l1: nullableNonNegative,
      l2: nullableNonNegative,
      l3: nullableNonNegative,
      neutral: nullableNonNegative,
    }),

    // Active Power
    activePower: z.object({
      l1: nullableFinite,
      l2: nullableFinite,
      l3: nullableFinite,
      total: nullableFinite,
    }),

    // Energy
    activeEnergyTotal: nullableNonNegative,

    // True Power Factor
    // PF setiap fase tetap dipertahankan.
    // Nilai null tidak membatalkan telemetry.
    truePowerFactor: z.object({
      l1: nullablePowerFactor,
      l2: nullablePowerFactor,
      l3: nullablePowerFactor,
      total: nullablePowerFactor,
    }),

  }),

});


// ==========================================================
// PM2120 STORAGE SCHEMA
// Sementara tetap mewajibkan angka karena kolom MySQL
// saat ini masih menggunakan NOT NULL.
// ==========================================================

export const pm2120StorageTelemetrySchema =
  pm2120TelemetrySchema
    .extend({

      recordId: z.string()
        .min(1)
        .max(100),

    })
    .superRefine((data, ctx) => {

      const requiredFields: Array<{
        path: (string | number)[];
        value: number | null;
      }> = [

        { path: ["electrical", "voltage", "l1n"], value: data.electrical.voltage.l1n },
        { path: ["electrical", "voltage", "l2n"], value: data.electrical.voltage.l2n },
        { path: ["electrical", "voltage", "l3n"], value: data.electrical.voltage.l3n },

        { path: ["electrical", "voltage", "l12"], value: data.electrical.voltage.l12 },
        { path: ["electrical", "voltage", "l23"], value: data.electrical.voltage.l23 },
        { path: ["electrical", "voltage", "l31"], value: data.electrical.voltage.l31 },

        { path: ["electrical", "current", "l1"], value: data.electrical.current.l1 },
        { path: ["electrical", "current", "l2"], value: data.electrical.current.l2 },
        { path: ["electrical", "current", "l3"], value: data.electrical.current.l3 },
        { path: ["electrical", "current", "neutral"], value: data.electrical.current.neutral },

        { path: ["electrical", "activePower", "l1"], value: data.electrical.activePower.l1 },
        { path: ["electrical", "activePower", "l2"], value: data.electrical.activePower.l2 },
        { path: ["electrical", "activePower", "l3"], value: data.electrical.activePower.l3 },
        { path: ["electrical", "activePower", "total"], value: data.electrical.activePower.total },

        { path: ["electrical", "activeEnergyTotal"], value: data.electrical.activeEnergyTotal },

        { path: ["electrical", "truePowerFactor", "l1"], value: data.electrical.truePowerFactor.l1 },
        { path: ["electrical", "truePowerFactor", "l2"], value: data.electrical.truePowerFactor.l2 },
        { path: ["electrical", "truePowerFactor", "l3"], value: data.electrical.truePowerFactor.l3 },
        { path: ["electrical", "truePowerFactor", "total"], value: data.electrical.truePowerFactor.total },

      ];

      for (const field of requiredFields) {

        if (field.value === null) {

          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: field.path,
            message: "NULL belum didukung oleh MySQL storage",
          });

        }

      }

    });


// ==========================================================
// TYPESCRIPT TYPE
// ==========================================================

export type PM2120Telemetry = z.infer<
  typeof pm2120TelemetrySchema
>;
