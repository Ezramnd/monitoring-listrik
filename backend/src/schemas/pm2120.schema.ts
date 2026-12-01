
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

    // Optional for compatibility with firmware versions before frequency support.
    frequency: nullableNonNegative.optional(),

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
// Semua parameter pengukuran boleh NULL.
// recordId tetap wajib untuk idempotensi MySQL.
// Timestamp wajib menggunakan WIB (+07:00).
// ==========================================================

export const pm2120StorageTelemetrySchema =
  pm2120TelemetrySchema.extend({

    recordId: z.string()
      .min(1)
      .max(100),

  });


// ==========================================================
// TYPESCRIPT TYPE
// ==========================================================

export type PM2120Telemetry = z.infer<
  typeof pm2120TelemetrySchema
>;
