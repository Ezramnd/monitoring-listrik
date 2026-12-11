import {
  useEffect,
  useState,
  type ReactNode,
} from "react";

import * as XLSX from "xlsx-js-style";

import {
  Activity,
  ArrowLeftRight,
  Gauge,
  RadioTower,
  RefreshCw,
  Zap,
  FileSpreadsheet,
  Save,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  usePM2120Realtime,
} from "@/hooks/usePM2120Realtime";

import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
} from "@/components/ui/table";

import {
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import {
  Database,
} from "lucide-react";

import {
  usePM2120History,
} from "@/hooks/usePM2120History";

// ==========================================
// CONFIGURATION
// ==========================================

const DEVICE_ID = "PM2120-001";


// ==========================================================
// PM2120 ALERT SETTINGS TYPES
// ==========================================================

interface PM2120AlertSettingsResponse {

  deviceId: string;

  voltageMin: number;

  voltageMax: number;

  voltageLLMin: number;

  voltageLLMax: number;

  currentMin: number;

  currentMax: number;

  energyTariffPerKwh: number | null;

  truePowerFactorMin: number;

}

interface PM2120AlertSettingsForm {

  voltageMin: string;

  voltageMax: string;

  voltageLLMin: string;

  voltageLLMax: string;

  currentMin: string;

  currentMax: string;

  energyTariffPerKwh: string;

  truePowerFactorMin: string;

}


// ==========================================
// PLN TARIFF CONFIGURATION
// ==========================================

const PLN_TARIFF_RAW =
  import.meta.env.VITE_PLN_TARIFF_PER_KWH;

const PLN_TARIFF_PER_KWH =
  Number(PLN_TARIFF_RAW);

const IS_VALID_PLN_TARIFF =
  PLN_TARIFF_RAW !== undefined &&
  PLN_TARIFF_RAW.trim() !== "" &&
  Number.isFinite(PLN_TARIFF_PER_KWH) &&
  PLN_TARIFF_PER_KWH >= 0;


// ==========================================================
// PM2120 EXPORT CONFIGURATION
// ==========================================================

const API_URL =
  import.meta.env.VITE_API_URL ??
  "http://localhost:3000";

type PM2120ExportField =
  | "voltage.l1n"
  | "voltage.l2n"
  | "voltage.l3n"
  | "voltage.l12"
  | "voltage.l23"
  | "voltage.l31"
  | "current.l1"
  | "current.l2"
  | "current.l3"
  | "current.neutral"
  | "activePower.l1"
  | "activePower.l2"
  | "activePower.l3"
  | "activePower.total"
  | "activeEnergyTotal"
  | "truePowerFactor.l1"
  | "truePowerFactor.l2"
  | "truePowerFactor.l3"
  | "truePowerFactor.total";

interface ExportFieldDefinition {
  key: PM2120ExportField;
  label: string;
  unit: string;
}

const EXPORT_FIELD_GROUPS: {
  title: string;
  fields: ExportFieldDefinition[];
}[] = [

  {
    title: "Voltage",
    fields: [
      { key: "voltage.l1n", label: "V L1-N", unit: "V" },
      { key: "voltage.l2n", label: "V L2-N", unit: "V" },
      { key: "voltage.l3n", label: "V L3-N", unit: "V" },
      { key: "voltage.l12", label: "V L1-L2", unit: "V" },
      { key: "voltage.l23", label: "V L2-L3", unit: "V" },
      { key: "voltage.l31", label: "V L3-L1", unit: "V" },
    ],
  },

  {
    title: "Current",
    fields: [
      { key: "current.l1", label: "I L1", unit: "A" },
      { key: "current.l2", label: "I L2", unit: "A" },
      { key: "current.l3", label: "I L3", unit: "A" },
      { key: "current.neutral", label: "I Neutral", unit: "A" },
    ],
  },

  {
    title: "Active Power",
    fields: [
      { key: "activePower.l1", label: "P L1", unit: "W" },
      { key: "activePower.l2", label: "P L2", unit: "W" },
      { key: "activePower.l3", label: "P L3", unit: "W" },
      { key: "activePower.total", label: "P Total", unit: "W" },
    ],
  },

  {
    title: "Energy",
    fields: [
      {
        key: "activeEnergyTotal",
        label: "Active Energy Total",
        unit: "kWh",
      },
    ],
  },

  {
    title: "True Power Factor",
    fields: [
      { key: "truePowerFactor.l1", label: "PF L1", unit: "PF" },
      { key: "truePowerFactor.l2", label: "PF L2", unit: "PF" },
      { key: "truePowerFactor.l3", label: "PF L3", unit: "PF" },
      { key: "truePowerFactor.total", label: "PF Total", unit: "PF" },
    ],
  },

];

// Default selection sesuai contoh yang Anda berikan.
const DEFAULT_EXPORT_FIELDS: PM2120ExportField[] = [
  "current.l1",
  "current.l2",
  "current.l3",
  "current.neutral",

  "activePower.l1",
  "activePower.l2",
  "activePower.l3",
  "activePower.total",

  "activeEnergyTotal",
];


// ==========================================================
// EXPORT API RESPONSE
// ==========================================================

interface PM2120ExportApiRow {
  id: number;
  timestamp: string;
  values: Partial<
    Record<PM2120ExportField, number | null>
  >;
}

interface PM2120ExportApiResponse {
  deviceId: string;
  from: string;
  to: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  count: number;
  baselineEnergyKwh: number | null;
  data: PM2120ExportApiRow[];
}


// ==========================================================
// WIB DATETIME HELPERS
// ==========================================================

function normalizeWibDateTime(
  value: string
): string {

  return value.length === 16
    ? `${value}:00`
    : value;

}

function formatExportTimestamp(
  value: string
): string {

  return value
    .replace("T", " ")
    .replace(/\+07:00$/, "");

}


// ==========================================================
// FORMAT LONG WIB DATETIME FOR EXCEL TITLE
// ==========================================================

function formatWibLongDateTime(
  value: string
): string {

  const normalized = value.replace("T", " ");

  const [datePart, timePart = "00:00:00"] =
    normalized.split(" ");

  const [year, month, day] =
    datePart.split("-");

  const monthNames = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ];

  return (
    `${Number(day)} ` +
    `${monthNames[Number(month) - 1]} ` +
    `${year} ${timePart}`
  );

}


// ==========================================================
// CURRENT DATETIME IN WIB
// ==========================================================

function getCurrentWibTimestamp(): string {

  const parts = new Intl.DateTimeFormat("en-GB", {

    timeZone: "Asia/Jakarta",

    day: "2-digit",
    month: "2-digit",
    year: "numeric",

    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",

    hourCycle: "h23",

  }).formatToParts(new Date());

  const getPart = (type: string) =>
    parts.find(part => part.type === type)?.value ?? "";

  return (
    `${getPart("day")}-` +
    `${getPart("month")}-` +
    `${getPart("year")} ` +
    `${getPart("hour")}:` +
    `${getPart("minute")}:` +
    `${getPart("second")}`
  );

}



// ==========================================
// FORMAT NUMBER - NULL SAFE
// ==========================================

// ==========================================
// FORMAT DATE TIME - WIB (UTC+7)
// ==========================================

function formatDateTime(
  value: string | number | Date | null | undefined
): string {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "—";
  }

  const date = value instanceof Date
    ? value
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function formatValue(
  value: number | null | undefined,
  decimals = 2
): string {

  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return "—";
  }

  return value.toFixed(decimals);
}

// ==========================================
// FORMAT RUPIAH
// ==========================================

function formatRupiah(
  value: number | null | undefined
): string {

  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return "—";
  }

  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

}

// ==========================================
// METRIC CARD
// ==========================================

function MetricCard({
  title,
  value,
  unit,
  icon,
  accent = "",
}: {
  title: string;
  value: string;
  unit: string;
  icon?: ReactNode;
  accent?: string;
}) {

  return (
    <Card className="min-w-0">

      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">

        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>

        <span className={`text-muted-foreground ${accent}`}>
          {icon}
        </span>

      </CardHeader>

      <CardContent>

        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">

          <span className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
            {value}
          </span>

          <span className="text-sm text-muted-foreground">
            {unit}
          </span>

        </div>

      </CardContent>

    </Card>
  );
}


// ==========================================================
// METRIC SECTION SETTING INPUT
// ==========================================================

function SectionSettingInput({

  label,

  unit,

  value,

  step,

  onChange,
  disabled = false,

}: {

  label: string;

  unit: string;

  value: string;

  step: string;

  onChange: (value: string) => void;
  disabled?: boolean;

}) {

  return (

    <label className="flex min-w-0 flex-col gap-1">

      <span className="text-[11px] font-medium text-muted-foreground">

        {label} ({unit})

      </span>

      <input

        type="number"

        inputMode="decimal"

        min="0"

        step={step}

        value={value}
        disabled={disabled}
        onChange={(event) =>
          onChange(event.target.value)
        }

        className="h-9 w-28 rounded-md border border-input bg-background px-2 text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60"

      />

    </label>

  );

}



// ==========================================
// METRIC SECTION
// ==========================================

function MetricSection({

  title,

  description,

  icon,

  children,

  controls,

  columns = "sm:grid-cols-2 lg:grid-cols-3",

}: {

  title: string;

  description: string;

  icon: ReactNode;

  children: ReactNode;

  controls?: ReactNode;

  columns?: string;

}) {

  return (

    <section className="space-y-3">

      {/* SECTION HEADER */}

      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">

        {/* TITLE */}

        <div className="flex items-start gap-3">

          <div className="mt-0.5 rounded-lg bg-muted p-2 text-muted-foreground">

            {icon}

          </div>

          <div>

            <h2 className="text-lg font-semibold tracking-tight">

              {title}

            </h2>

            <p className="text-sm text-muted-foreground">

              {description}

            </p>

          </div>

        </div>

        {/* SETTING INPUTS */}

        {controls && (

          <div className="flex flex-wrap items-end gap-2 md:justify-end">

            {controls}

          </div>

        )}

      </div>

      {/* METRIC CARDS */}

      <div className={`grid gap-3 ${columns}`}>

        {children}

      </div>

    </section>

  );

}


// ==========================================
// MAIN PAGE
// ==========================================

export default function PM2120Page() {

  const { user } = useAuth();
  const canEditSettings = user?.role === "admin" || user?.role === "technician";

  const {
    data,
    connected,
    isOnline,
  } = usePM2120Realtime(DEVICE_ID);

  const {
    rows: mysqlRows,
    total: mysqlTotal,
    totalPages: mysqlTotalPages,
    page: mysqlPage,
    loading: mysqlLoading,
    error: mysqlError,
    setPage: setMysqlPage,
    refresh: refreshMysqlHistory,
  } = usePM2120History(DEVICE_ID);

  const electrical = data?.telemetry.electrical;


// ==========================================================
// PM2120 ALERT SETTINGS STATE
// ==========================================================

const [alertSettings, setAlertSettings] =
  useState<PM2120AlertSettingsForm>({

    voltageMin: "200",

    voltageMax: "240",

    voltageLLMin: "346.41",

    voltageLLMax: "415.69",

    currentMin: "0",

    currentMax: "20",

    energyTariffPerKwh:
      IS_VALID_PLN_TARIFF
        ? String(PLN_TARIFF_PER_KWH)
        : "0",

    truePowerFactorMin: "0.5",

  });

const [settingsLoading, setSettingsLoading] =
  useState(true);

const [settingsSaving, setSettingsSaving] =
  useState(false);

const [settingsError, setSettingsError] =
  useState<string | null>(null);

const [settingsMessage, setSettingsMessage] =
  useState<string | null>(null);


// ==========================================================
// EXPORT STATE
// ==========================================================

const [exportOpen, setExportOpen] = useState(false);

const [exportFrom, setExportFrom] = useState("");

const [exportTo, setExportTo] = useState("");

const [selectedExportFields, setSelectedExportFields] =
  useState<PM2120ExportField[]>(
    DEFAULT_EXPORT_FIELDS
  );

const [exportTariff, setExportTariff] = useState(
  IS_VALID_PLN_TARIFF
    ? String(PLN_TARIFF_PER_KWH)
    : ""
);

const [exporting, setExporting] = useState(false);

const [exportProgress, setExportProgress] =
  useState("");

const [exportError, setExportError] =
  useState<string | null>(null);

const hasEnergySelected =
  selectedExportFields.includes("activeEnergyTotal");


// ==========================================================
// LOAD PM2120 ALERT SETTINGS
// ==========================================================

useEffect(() => {

  let cancelled = false;

  async function loadAlertSettings() {

    try {

      const response = await fetch(

        `${API_URL}/api/pm2120/${encodeURIComponent(DEVICE_ID)}/alert-settings`

      );

      const result =
        await response.json() as
          PM2120AlertSettingsResponse & {
            message?: string;
          };

      if (!response.ok) {

        throw new Error(
          result.message ??
          "Gagal mengambil pengaturan PM2120."
        );

      }

      if (cancelled) {
        return;
      }

      // Gunakan tarif database jika sudah tersedia.
      // Jika belum, gunakan tarif .env lama.

      const tariff =
        result.energyTariffPerKwh ??
        (
          IS_VALID_PLN_TARIFF
            ? PLN_TARIFF_PER_KWH
            : 0
        );

      setAlertSettings({

        voltageMin:
          String(result.voltageMin),

        voltageMax:
          String(result.voltageMax),

        voltageLLMin:
          String(result.voltageLLMin),

        voltageLLMax:
          String(result.voltageLLMax),

        currentMin:
          String(result.currentMin),

        currentMax:
          String(result.currentMax),

        energyTariffPerKwh:
          String(tariff),

        truePowerFactorMin:
          String(result.truePowerFactorMin),

      });

      // Jadikan tarif tersimpan sebagai
      // default untuk ekspor XLSX.

      setExportTariff(
        String(tariff)
      );

    } catch (error) {

      if (!cancelled) {

        setSettingsError(

          error instanceof Error
            ? error.message
            : "Gagal mengambil pengaturan PM2120."

        );

      }

    } finally {

      if (!cancelled) {

        setSettingsLoading(false);

      }

    }

  }

  void loadAlertSettings();

  return () => {

    cancelled = true;

  };

}, []);


// ==========================================================
// SAVE PM2120 ALERT SETTINGS
// ==========================================================

async function handleSaveAlertSettings() {

  if (!canEditSettings) {
    setSettingsError("Login sebagai admin atau technician diperlukan untuk mengubah pengaturan.");
    return;
  }

  setSettingsError(null);

  setSettingsMessage(null);


  // ======================================
  // CONVERT INPUT TO NUMBER
  // ======================================

  if (

    Object.values(alertSettings as PM2120AlertSettingsForm).some(
      value => value.trim() === ""
    )

  ) {

    setSettingsError(
      "Semua pengaturan harus diisi."
    );

    return;

  }

  const voltageMin =
    Number(alertSettings.voltageMin);

  const voltageMax =
    Number(alertSettings.voltageMax);

  const voltageLLMin =
    Number(alertSettings.voltageLLMin);

  const voltageLLMax =
    Number(alertSettings.voltageLLMax);

  const currentMin =
    Number(alertSettings.currentMin);

  const currentMax =
    Number(alertSettings.currentMax);

  const energyTariffPerKwh =
    Number(alertSettings.energyTariffPerKwh);

  const truePowerFactorMin =
    Number(alertSettings.truePowerFactorMin);


  // ======================================
  // VALIDATE NUMBERS
  // ======================================

  if (

    ![

      voltageMin,

      voltageMax,

      voltageLLMin,

      voltageLLMax,

      currentMin,

      currentMax,

      energyTariffPerKwh,

      truePowerFactorMin,

    ].every(Number.isFinite)

  ) {

    setSettingsError(
      "Terdapat angka yang tidak valid."
    );

    return;

  }


  // ======================================
  // VALIDATE RANGES
  // ======================================

  if (

    voltageMin <= 0 ||
    voltageMax <= voltageMin

  ) {

    setSettingsError(
      "Voltage maksimum harus lebih besar dari minimum."
    );

    return;

  }

  if (
    currentMin < 0 ||
    currentMax <= 0 ||
    currentMin >= currentMax
  ) {

    setSettingsError(
      "Current minimum harus nol atau lebih, dan harus lebih kecil dari current maksimum."
    );

    return;

  }

  if (
    voltageLLMin <= 0 ||
    voltageLLMax <= voltageLLMin
  ) {

    setSettingsError(
      "Voltage L-L maksimum harus lebih besar dari minimum."
    );

    return;

  }

  if (energyTariffPerKwh < 0) {

    setSettingsError(
      "Tarif PLN tidak boleh negatif."
    );

    return;

  }

  if (

    truePowerFactorMin <= 0 ||
    truePowerFactorMin > 1

  ) {

    setSettingsError(
      "Minimum True PF harus berada di antara 0 dan 1."
    );

    return;

  }


  // ======================================
  // SEND TO BACKEND
  // ======================================

  setSettingsSaving(true);

  try {

    const response = await apiFetch(

      `${API_URL}/api/pm2120/${encodeURIComponent(DEVICE_ID)}/alert-settings`,

      {

        method: "PUT",

        headers: {

          "Content-Type": "application/json",

        },

        body: JSON.stringify({

          voltageMin,

          voltageMax,

          voltageLLMin,

          voltageLLMax,

          currentMin,

          currentMax,

          energyTariffPerKwh,

          truePowerFactorMin,

        }),

      }

    );

    const result = await response.json() as {

      message?: string;

      settings?: PM2120AlertSettingsResponse;

    };

    if (!response.ok || !result.settings) {

      throw new Error(

        result.message ??
        "Gagal menyimpan pengaturan."

      );

    }

    const saved = result.settings;


    // ======================================
    // UPDATE FRONTEND STATE
    // ======================================

    setAlertSettings({

      voltageMin:
        String(saved.voltageMin),

      voltageMax:
        String(saved.voltageMax),

      voltageLLMin:
        String(saved.voltageLLMin),

      voltageLLMax:
        String(saved.voltageLLMax),

      currentMin:
        String(saved.currentMin),

      currentMax:
        String(saved.currentMax),

      energyTariffPerKwh:
        String(saved.energyTariffPerKwh),

      truePowerFactorMin:
        String(saved.truePowerFactorMin),

    });


    // Update default tarif ekspor XLSX.

    setExportTariff(
      String(saved.energyTariffPerKwh)
    );


    setSettingsMessage(
      "Pengaturan PM2120 berhasil disimpan."
    );

  } catch (error) {

    setSettingsError(

      error instanceof Error
        ? error.message
        : "Gagal menyimpan pengaturan PM2120."

    );

  } finally {

    setSettingsSaving(false);

  }

}


// ==========================================================
// TOGGLE EXPORT FIELD
// ==========================================================

function toggleExportField(
  field: PM2120ExportField
) {

  setSelectedExportFields((previous) => {

    if (previous.includes(field)) {

      return previous.filter(
        item => item !== field
      );

    }

    return [...previous, field];

  });

}


// ==========================================================
// EXPORT PM2120 TO XLSX
// ==========================================================

async function handleExportXlsx() {

  setExportError(null);
  setExportProgress("");

  // ======================================
  // 1. VALIDATE INPUT
  // ======================================

  if (!exportFrom || !exportTo) {

    setExportError(
      "Tanggal dan waktu awal serta akhir wajib diisi."
    );

    return;

  }

  if (selectedExportFields.length === 0) {

    setExportError(
      "Pilih minimal satu parameter untuk diekspor."
    );

    return;

  }

  const fromWib = normalizeWibDateTime(exportFrom);
  const toWib = normalizeWibDateTime(exportTo);

  if (fromWib > toWib) {

    setExportError(
      "Waktu mulai tidak boleh melebihi waktu selesai."
    );

    return;

  }

  const tariff = Number(exportTariff);

  if (
    hasEnergySelected &&
    (
      !exportTariff.trim() ||
      !Number.isFinite(tariff) ||
      tariff < 0
    )
  ) {

    setExportError(
      "Tarif PLN harus berupa angka yang valid."
    );

    return;

  }

  // Susun parameter sesuai urutan kelompok.
  const selectedDefinitions =
    EXPORT_FIELD_GROUPS.flatMap(
      group => group.fields
    ).filter(
      field => selectedExportFields.includes(field.key)
    );

  setExporting(true);

  try {

    // ======================================
    // 2. FETCH ALL MYSQL RECORDS
    // ======================================

    const allRecords: PM2120ExportApiRow[] = [];

    const pageSize = 5000;

    let totalPages = 1;
    let totalRecords = 0;

    let baselineEnergyKwh: number | null = null;

    for (
      let page = 1;
      page <= totalPages;
      page++
    ) {

      const params = new URLSearchParams({

        from: fromWib,
        to: toWib,

        fields: selectedDefinitions
          .map(field => field.key)
          .join(","),

        page: String(page),

        pageSize: String(pageSize),

      });

      const response = await fetch(

        `${API_URL}/api/pm2120/${encodeURIComponent(DEVICE_ID)}/export?${params}`,

        {
          method: "GET",
          cache: "no-store",
        }

      );

      if (!response.ok) {

        const errorBody = await response
          .json()
          .catch(() => ({}));

        throw new Error(
          errorBody.message ??
          `HTTP ${response.status}`
        );

      }

      const result: PM2120ExportApiResponse =
        await response.json();

      if (page === 1) {

        totalRecords = result.total;

        totalPages = result.totalPages;

        baselineEnergyKwh =
          result.baselineEnergyKwh;

      }

      allRecords.push(...result.data);

      setExportProgress(
        `Mengambil data MySQL: ${allRecords.length.toLocaleString("id-ID")} / ${totalRecords.toLocaleString("id-ID")} records`
      );

    }

    if (allRecords.length === 0) {

      throw new Error(
        "Tidak ada data pada rentang waktu yang dipilih."
      );

    }

    if (allRecords.length !== totalRecords) {

      throw new Error(
        "Jumlah data yang diterima tidak sesuai dengan jumlah record MySQL."
      );

    }

    
    // ======================================
    // 3. PREPARE EXCEL HEADERS
    // ======================================

    const hasEnergy =
      selectedExportFields.includes("activeEnergyTotal");

    const headers = [

      "Timestamp (WIB)",

      ...selectedDefinitions.map(
        field => `${field.label} (${field.unit})`
      ),

    ];

    if (hasEnergy) {

      headers.push(
        "Energy Delta (kWh)",
        "Biaya Interval (Rp)"
      );

    }

    const dataRows: (string | number | null)[][] = [
      headers,
    ];


    // ======================================
    // 4. ENERGY COST CALCULATION
    // ======================================

    let previousEnergy = baselineEnergyKwh;

    let totalEnergyKwh = 0;

    let totalEnergyCost = 0;

    let calculatedIntervals = 0;

    let missingBaselineIntervals = 0;

    let meterResetIntervals = 0;


    // ======================================
    // 5. BUILD DATA ROWS
    // ======================================

    for (const record of allRecords) {

      const row: (string | number | null)[] = [

        formatExportTimestamp(record.timestamp),

        ...selectedDefinitions.map(
          field => record.values[field.key] ?? null
        ),

      ];

      if (hasEnergy) {

        const currentEnergy =
          record.values.activeEnergyTotal ?? null;

        let energyDelta: number | null = null;

        let intervalCost: number | null = null;

        if (
          typeof currentEnergy === "number" &&
          Number.isFinite(currentEnergy)
        ) {

          if (previousEnergy === null) {

            missingBaselineIntervals++;

          } else if (
            currentEnergy >= previousEnergy
          ) {

            energyDelta =
              currentEnergy - previousEnergy;

            intervalCost =
              energyDelta * tariff;

            totalEnergyKwh += energyDelta;

            totalEnergyCost += intervalCost;

            calculatedIntervals++;

          } else {

            meterResetIntervals++;

          }

          previousEnergy = currentEnergy;

        }

        row.push(
          energyDelta,
          intervalCost
        );

      }

      dataRows.push(row);

    }


    // ======================================
    // 6. CREATE DATA WORKSHEET
    // ======================================

    setExportProgress(
      "Membuat format Data Pengukuran..."
    );

    const reportTitle =
      `Detail Monitoring PM2120 ` +
      `${formatWibLongDateTime(fromWib)} s/d ` +
      `${formatWibLongDateTime(toWib)}`;

    const reportSubtitle =
      `Data diambil pada : ${getCurrentWibTimestamp()}`;

    // Baris pertama dan kedua merupakan judul.
    // Header tabel berada pada baris ketiga.

    const worksheetRows: (
      string | number | null
    )[][] = [

      [reportTitle],

      [reportSubtitle],

      ...dataRows,

    ];

    const dataSheet =
      XLSX.utils.aoa_to_sheet(worksheetRows);

    const lastColumnIndex =
      headers.length - 1;

    // ======================================
    // 7. DATA SHEET MERGE & DIMENSIONS
    // ======================================

    dataSheet["!merges"] = [

      {
        s: { r: 0, c: 0 },
        e: { r: 0, c: lastColumnIndex },
      },

      {
        s: { r: 1, c: 0 },
        e: { r: 1, c: lastColumnIndex },
      },

    ];

    // Lebar kolom mengikuti template.
    // Kolom pertama untuk timestamp.
    // Kolom pengukuran mengikuti pilihan pengguna.

    dataSheet["!cols"] = [

      { wch: 23.83 },

      ...selectedDefinitions.map((_, index) => ({
        wch: index === 0 ? 18.83 : 13,
      })),

      ...(hasEnergy
        ? [
            { wch: 22.83 },
            { wch: 13 },
          ]
        : []),

    ];

    // Tinggi setiap baris.

    dataSheet["!rows"] = [

      { hpt: 34 },

      { hpt: 15.5 },

      { hpt: 30 },

      ...allRecords.map(() => ({
        hpt: 15.5,
      })),

    ];


    // ======================================
    // 8. DATA SHEET STYLING
    // ======================================

    const thinBorder = {

      top: {
        style: "thin",
        color: { rgb: "000000" },
      },

      bottom: {
        style: "thin",
        color: { rgb: "000000" },
      },

      left: {
        style: "thin",
        color: { rgb: "000000" },
      },

      right: {
        style: "thin",
        color: { rgb: "000000" },
      },

    };

    // --------------------------------------
    // TITLE: A1 sampai kolom terakhir
    // --------------------------------------

    dataSheet["A1"].s = {

      font: {
        name: "Calibri",
        sz: 14,
        bold: true,
        color: { rgb: "000000" },
      },

      alignment: {
        horizontal: "center",
        vertical: "center",
      },

    };

    // --------------------------------------
    // SUBTITLE: A2
    // --------------------------------------

    dataSheet["A2"].s = {

      font: {
        name: "Calibri",
        sz: 10,
        italic: true,
        color: { rgb: "000000" },
      },

      alignment: {
        horizontal: "left",
        vertical: "center",
      },

    };

    // --------------------------------------
    // HEADER: ROW 3
    // --------------------------------------

    for (
      let column = 0;
      column <= lastColumnIndex;
      column++
    ) {

      const address =
        XLSX.utils.encode_cell({

          r: 2,
          c: column,

        });

      const cell = dataSheet[address];

      if (cell) {

        cell.s = {

          font: {
            name: "Calibri",
            sz: 12,
            color: { rgb: "000000" },
          },

          alignment: {
            horizontal: "center",
            vertical: "center",
          },

          border: thinBorder,

        };

      }

    }

    // --------------------------------------
    // BODY: ROW 4 DAN SETERUSNYA
    // --------------------------------------

    for (
      let rowIndex = 3;
      rowIndex < worksheetRows.length;
      rowIndex++
    ) {

      for (
        let column = 0;
        column <= lastColumnIndex;
        column++
      ) {

        const address =
          XLSX.utils.encode_cell({

            r: rowIndex,
            c: column,

          });

        const cell = dataSheet[address];

        if (!cell) {
          continue;
        }

        // Font isi data.
        // Tidak menggunakan border atau fill.

        cell.s = {

          font: {
            name: "Calibri",
            sz: 12,
            color: { rgb: "000000" },
          },

        };

        // Kolom pertama adalah timestamp.
        if (column === 0) {
          continue;
        }

        // Kolom parameter pengukuran.
        if (
          column >= 1 &&
          column <= selectedDefinitions.length
        ) {

          const field =
            selectedDefinitions[column - 1];

          if (field.key.startsWith("voltage.")) {

            cell.z = "0.00";

          } else if (
            field.key.startsWith("current.")
          ) {

            cell.z = "0.000";

          } else if (
            field.key.startsWith("activePower.")
          ) {

            cell.z = "0.000";

          } else {

            cell.z = "0.00000";

          }

        }

        // Energy Delta.
        if (
          hasEnergy &&
          column === selectedDefinitions.length + 1
        ) {

          cell.z = "0.00000";

        }

        // Biaya Interval.
        if (
          hasEnergy &&
          column === selectedDefinitions.length + 2
        ) {

          cell.z = "#,##0.00";

        }

      }

    }


    // ======================================
    // 9. CREATE SUMMARY WORKSHEET
    // ======================================

    setExportProgress(
      "Membuat format Ringkasan..."
    );

    const summaryRows: (
      string | number | null
    )[][] = [

      ["RINGKASAN DATA MONITORING LISTRIK"],

      [],

      ["Device ID", DEVICE_ID],

      [
        "Periode Mulai (WIB)",
        fromWib.replace("T", " "),
      ],

      [
        "Periode Selesai (WIB)",
        toWib.replace("T", " "),
      ],

      [
        "Jumlah Record",
        allRecords.length,
      ],

    ];

    if (hasEnergy) {

      summaryRows.push(

        [
          "Tarif PLN (Rp/kWh)",
          tariff,
        ],

        [
          "Baseline Sebelum Periode (kWh)",
          baselineEnergyKwh,
        ],

        [
          "Total Konsumsi Terhitung (kWh)",
          totalEnergyKwh,
        ],

        [
          "Total Estimasi Biaya (Rp)",
          totalEnergyCost,
        ],

        [
          "Interval Berhasil Dihitung",
          calculatedIntervals,
        ],

        [
          "Interval Tanpa Baseline",
          missingBaselineIntervals,
        ],

        [
          "Indikasi Reset Meter",
          meterResetIntervals,
        ],

        [
          "Metode Perhitungan",
          "Selisih Active Energy Total antar-record x tarif PLN",
        ],

      );

    }


    // ======================================
    // 10. SUMMARY SHEET DIMENSIONS
    // ======================================

    const summarySheet =
      XLSX.utils.aoa_to_sheet(summaryRows);

    summarySheet["!merges"] = [

      {
        s: { r: 0, c: 0 },
        e: { r: 0, c: 1 },
      },

    ];

    summarySheet["!cols"] = [

      { wch: 38.83 },

      { wch: 65.83 },

    ];

    summarySheet["!rows"] =
      summaryRows.map(() => ({
        hpt: 15.5,
      }));


    // ======================================
    // 11. SUMMARY SHEET STYLING
    // ======================================

    summarySheet["A1"].s = {

      font: {
        name: "Calibri",
        sz: 12,
        bold: true,
        color: { rgb: "000000" },
      },

      alignment: {
        horizontal: "center",
        vertical: "center",
      },

    };

    // Seluruh tabel ringkasan memiliki border tipis.
    // Baris 1 dan 2 tidak menggunakan border.

    for (
      let rowIndex = 2;
      rowIndex < summaryRows.length;
      rowIndex++
    ) {

      for (
        let column = 0;
        column < 2;
        column++
      ) {

        const address =
          XLSX.utils.encode_cell({

            r: rowIndex,
            c: column,

          });

        // Pastikan cell kosong tetap mempunyai border.
        const cell = summarySheet[address] ?? {

          t: "s",
          v: "",

        };

        summarySheet[address] = cell;

        cell.s = {

          font: {
            name: "Calibri",
            sz: 12,
            color: { rgb: "000000" },
          },

          alignment: {
            horizontal: "left",
            vertical: "center",
          },

          border: thinBorder,

        };

      }

    }

    // --------------------------------------
    // NUMBER FORMATS SUMMARY
    // --------------------------------------

    if (hasEnergy) {

      // Tarif PLN.
      if (summarySheet["B7"]) {
        summarySheet["B7"].z = "#,##0.00";
      }

      // Baseline energi.
      if (summarySheet["B8"]) {
        summarySheet["B8"].z = "0.00000";
      }

      // Total konsumsi.
      if (summarySheet["B9"]) {
        summarySheet["B9"].z = "0.00000";
      }

      // Total biaya.
      if (summarySheet["B10"]) {
        summarySheet["B10"].z = "#,##0.00";
      }

    }


    // ======================================
    // 12. CREATE WORKBOOK
    // ======================================

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      dataSheet,
      "Data Pengukuran"
    );

    XLSX.utils.book_append_sheet(
      workbook,
      summarySheet,
      "Ringkasan"
    );


    // ======================================
    // 10. DOWNLOAD XLSX
    // ======================================

    const filename =
      `PM2120_${fromWib.replace("T", "_").replace(/:/g, "-")}` +
      `_to_${toWib.replace("T", "_").replace(/:/g, "-")}.xlsx`;

    XLSX.writeFile(
      workbook,
      filename
    );

    setExportProgress(
      `Berhasil membuat Excel dengan ${allRecords.length.toLocaleString("id-ID")} records.`
    );

  } catch (error) {

    console.error(
      "[PM2120 EXPORT] Failed:",
      error
    );

    setExportError(
      error instanceof Error
        ? error.message
        : "Gagal membuat file Excel."
    );

  } finally {

    setExporting(false);

  }

}
  
  // ==========================================
  // ENERGY COST CALCULATION
  // ==========================================

  const activeEnergyKwh =
    electrical?.activeEnergyTotal;

  const currentTariff =
    Number(alertSettings.energyTariffPerKwh);

  const estimatedEnergyCost =

    alertSettings.energyTariffPerKwh.trim() !== "" &&

    Number.isFinite(currentTariff) &&

    currentTariff >= 0 &&

    typeof activeEnergyKwh === "number" &&

    Number.isFinite(activeEnergyKwh) &&

    activeEnergyKwh >= 0

      ? activeEnergyKwh * currentTariff

      : null;


  const lastUpdate = data?.telemetry.timestamp
    ? new Date(
        data.telemetry.timestamp
      ).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "medium",
        timeZone: "Asia/Jakarta",
      })
    : "Belum ada data";

  // ========================================
  // RENDER
  // ========================================

  return (

    <div className="space-y-7 p-4 md:p-6">

      {/* ================================== */}
      {/* PAGE HEADER */}
      {/* ================================== */}

      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">

        <div>

          <div className="mb-2 flex flex-wrap items-center gap-2">

            <Badge variant="outline">
              Power Meter
            </Badge>

            <Badge variant="secondary">
              Schneider PM2120
            </Badge>

            <Badge variant="outline">
              {DEVICE_ID}
            </Badge>

          </div>

          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            Monitoring PM2120
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Three-phase electrical parameters and energy consumption
          </p>

        </div>

        {/* CONNECTION STATUS */}

        <div className="flex flex-wrap items-center gap-2">

          <Badge
            variant="outline"
            className="gap-1.5 px-3 py-1.5"
          >

            <RadioTower className="size-3.5" />

            Backend:

            {connected ? "Connected" : "Disconnected"}

          </Badge>

          <Badge
            variant="outline"
            className="gap-1.5 px-3 py-1.5"
          >

            <span
              className={`size-2 rounded-full ${
                isOnline
                  ? "bg-green-500"
                  : "bg-muted-foreground"
              }`}
            />

            PM2120:

            {isOnline ? "Online" : "Offline"}

          </Badge>

          {canEditSettings ? (
            <button
              type="button"
              onClick={handleSaveAlertSettings}
              disabled={settingsLoading || settingsSaving}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              <Save className="size-4" />
              {settingsLoading
                ? "Memuat Pengaturan..."
                : settingsSaving
                  ? "Menyimpan..."
                  : "Simpan Pengaturan"}
            </button>
          ) : (
            <Badge variant="outline" className="px-3 py-2">Mode hanya baca · Login untuk mengubah batas</Badge>
          )}

        </div>

      </div>

      {settingsError && (

        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {settingsError}
        </div>

      )}

      {settingsMessage && (

        <div className="rounded-md border border-green-500/30 bg-green-500/5 p-3 text-sm text-green-600">
          {settingsMessage}
        </div>

      )}

      {!canEditSettings && (
        <div className="rounded-md border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
          Pengunjung dapat melihat seluruh parameter dan batas yang berlaku. Untuk mengubah nilai minimum, maksimum, atau tarif, login menggunakan akun admin atau technician.
        </div>
      )}

      {/* ================================== */}
      {/* LIVE INFORMATION */}
      {/* ================================== */}

      <Card className="border-dashed bg-muted/20">

        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">

          <div className="flex items-start gap-3">

            <div className="rounded-lg bg-background p-2 text-muted-foreground">

              <RefreshCw className="size-4" />

            </div>

            <div>

              <p className="text-sm font-medium">

                {isOnline
                  ? "Receiving live telemetry"
                  : "Waiting for telemetry"}

              </p>

              <p className="text-xs leading-relaxed text-muted-foreground">

                {isOnline
                  ? "Data pengukuran diterima secara realtime dari backend."
                  : connected
                    ? "Backend terhubung. Menunggu data terbaru dari PM2120."
                    : "Belum terhubung dengan backend. Periksa koneksi server."}

              </p>

            </div>

          </div>

          <div className="shrink-0 text-xs text-muted-foreground">

            <p>Last update:</p>

            <p className="font-medium">
              {lastUpdate}
            </p>

          </div>

        </CardContent>

      </Card>

      {/* ================================== */}
      {/* 1. VOLTAGE */}
      {/* ================================== */}

      
        <MetricSection

          title="Voltage"

          description="Batas L-N untuk alert tegangan dan batas L-L untuk rentang gauge dashboard."

          icon={<Zap className="size-4" />}

          controls={

            <>

              <SectionSettingInput

                label="Minimum L-N"

                unit="V"

                step="0.1"

                value={alertSettings.voltageMin}

                disabled={!canEditSettings}
                onChange={(value) =>
                  setAlertSettings(previous => ({
                    ...previous,
                    voltageMin: value,
                  }))
                }

              />

              <SectionSettingInput

                label="Maksimum L-N"

                unit="V"

                step="0.1"

                value={alertSettings.voltageMax}

                disabled={!canEditSettings}
                onChange={(value) =>
                  setAlertSettings(previous => ({
                    ...previous,
                    voltageMax: value,
                  }))
                }

              />

              <SectionSettingInput

                label="Minimum L-L"

                unit="V"

                step="0.1"

                value={alertSettings.voltageLLMin}

                disabled={!canEditSettings}
                onChange={(value) =>
                  setAlertSettings(previous => ({
                    ...previous,
                    voltageLLMin: value,
                  }))
                }

              />

              <SectionSettingInput

                label="Maksimum L-L"

                unit="V"

                step="0.1"

                value={alertSettings.voltageLLMax}

                disabled={!canEditSettings}
                onChange={(value) =>
                  setAlertSettings(previous => ({
                    ...previous,
                    voltageLLMax: value,
                  }))
                }

              />

            </>

          }

        >


        <MetricCard
          title="Voltage L1 – N"
          value={formatValue(electrical?.voltage.l1n, 1)}
          unit="V"
        />

        <MetricCard
          title="Voltage L2 – N"
          value={formatValue(electrical?.voltage.l2n, 1)}
          unit="V"
        />

        <MetricCard
          title="Voltage L3 – N"
          value={formatValue(electrical?.voltage.l3n, 1)}
          unit="V"
        />

        <MetricCard
          title="Voltage L1 – L2"
          value={formatValue(electrical?.voltage.l12, 1)}
          unit="V"
        />

        <MetricCard
          title="Voltage L2 – L3"
          value={formatValue(electrical?.voltage.l23, 1)}
          unit="V"
        />

        <MetricCard
          title="Voltage L3 – L1"
          value={formatValue(electrical?.voltage.l31, 1)}
          unit="V"
        />

      </MetricSection>

      {/* ================================== */}
      {/* 2. CURRENT */}
      {/* ================================== */}

      
        <MetricSection

          title="Current"

          description="Minimum untuk rentang gauge; maksimum juga digunakan sebagai ambang alert arus."

          icon={<Activity className="size-4" />}

          columns="sm:grid-cols-2 lg:grid-cols-4"

          controls={

            <>

              <SectionSettingInput

                label="Minimum"

                unit="A"

                step="0.01"

                value={alertSettings.currentMin}

                disabled={!canEditSettings}
                onChange={(value) =>
                  setAlertSettings(previous => ({
                    ...previous,
                    currentMin: value,
                  }))
                }

              />

              <SectionSettingInput

                label="Maksimum"

                unit="A"

                step="0.01"

                value={alertSettings.currentMax}

                disabled={!canEditSettings}
                onChange={(value) =>
                  setAlertSettings(previous => ({
                    ...previous,
                    currentMax: value,
                  }))
                }

              />

            </>

          }

        >


        <MetricCard
          title="Current L1"
          value={formatValue(electrical?.current.l1)}
          unit="A"
        />

        <MetricCard
          title="Current L2"
          value={formatValue(electrical?.current.l2)}
          unit="A"
        />

        <MetricCard
          title="Current L3"
          value={formatValue(electrical?.current.l3)}
          unit="A"
        />

        <MetricCard
          title="Current Neutral"
          value={formatValue(electrical?.current.neutral)}
          unit="A"
        />

      </MetricSection>

      {/* ================================== */}
      {/* 3. ACTIVE POWER */}
      {/* ================================== */}

      <MetricSection
        title="Active Power"
        description="Daya aktif per fasa dan total daya aktif sistem"
        icon={<Zap className="size-4" />}
      >

        <MetricCard
          title="Active Power L1"
          value={formatValue(electrical?.activePower.l1, 3)}
          unit="W"
        />

        <MetricCard
          title="Active Power L2"
          value={formatValue(electrical?.activePower.l2, 3)}
          unit="W"
        />

        <MetricCard
          title="Active Power L3"
          value={formatValue(electrical?.activePower.l3, 3)}
          unit="W"
        />

        <MetricCard
          title="Active Power Total"
          value={formatValue(electrical?.activePower.total, 3)}
          unit="W"
          icon={<Zap className="size-5" />}
          accent="text-primary"
        />

      </MetricSection>

      {/* ================================== */}
      {/* 4. ENERGY */}
      {/* ================================== */}

      
        <MetricSection

          title="Energy"

          description="Akumulasi energi aktif yang tercatat oleh power meter"

          icon={<Gauge className="size-4" />}

          columns="sm:grid-cols-2 lg:grid-cols-3"

          controls={

            <SectionSettingInput

              label="Tarif PLN"

              unit="Rp/kWh"

              step="0.01"

              value={alertSettings.energyTariffPerKwh}

                disabled={!canEditSettings}
              onChange={(value) =>
                setAlertSettings(previous => ({
                  ...previous,
                  energyTariffPerKwh: value,
                }))
              }

            />

          }

        >


        <MetricCard
          title="Active Energy Total"
          value={formatValue(electrical?.activeEnergyTotal, 2)}
          unit="kWh"
          icon={<Gauge className="size-5" />}
          accent="text-primary"
        />

        {/* ESTIMATED ENERGY COST */}

         <MetricCard
          title="Estimasi Biaya Energi PLN"
          value={formatRupiah(estimatedEnergyCost)}
          unit=""
          icon={<Gauge className="size-5" />}
          accent="text-green-500"
        />

      </MetricSection>

      {/* ================================== */}
      {/* 5. FREQUENCY */}
      {/* ================================== */}

      <MetricSection
        title="Frequency"
        description="Frekuensi jaringan listrik dari PM2120, diperbarui secara realtime melalui MQTT."
        icon={<RadioTower className="size-4" />}
        columns="sm:grid-cols-2 lg:grid-cols-3"
      >
        <MetricCard
          title="Frequency"
          value={formatValue(electrical?.frequency, 2)}
          unit="Hz"
          icon={<RadioTower className="size-5" />}
          accent="text-primary"
        />
      </MetricSection>

      {/* ================================== */}
      {/* 6. TRUE POWER FACTOR */}
      {/* ================================== */}

      
        <MetricSection

          title="True Power Factor"

          description="True power factor pada setiap fasa dan nilai total sistem"

          icon={<ArrowLeftRight className="size-4" />}

          controls={

            <SectionSettingInput

              label="Minimum PF Total"

              unit="PF"

              step="0.01"

              value={alertSettings.truePowerFactorMin}

                disabled={!canEditSettings}
              onChange={(value) =>
                setAlertSettings(previous => ({
                  ...previous,
                  truePowerFactorMin: value,
                }))
              }

            />

          }

        >


        <MetricCard
          title="True PF L1"
          value={formatValue(electrical?.truePowerFactor.l1, 3)}
          unit="PF"
        />

        <MetricCard
          title="True PF L2"
          value={formatValue(electrical?.truePowerFactor.l2, 3)}
          unit="PF"
        />

        <MetricCard
          title="True PF L3"
          value={formatValue(electrical?.truePowerFactor.l3, 3)}
          unit="PF"
        />

        <MetricCard
          title="True PF Total"
          value={formatValue(electrical?.truePowerFactor.total, 3)}
          unit="PF"
          icon={<ArrowLeftRight className="size-5" />}
          accent="text-primary"
        />

      </MetricSection>

      
   
{/* ================================== */}
{/* MYSQL HISTORY TABLE */}
{/* ================================== */}

<Card>

  <CardHeader>

    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">

      <div>
        <CardTitle className="flex items-center gap-2">
          <Database className="size-5" />
          Histori Pengukuran PM2120
        </CardTitle>

        <p className="mt-1 text-sm text-muted-foreground">
          Seluruh data pengukuran yang tersimpan di database MySQL.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">

        <button
          type="button"
          onClick={refreshMysqlHistory}
          disabled={mysqlLoading}
          className="inline-flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw
            className={`size-4 ${
              mysqlLoading ? "animate-spin" : ""
            }`}
          />
          Refresh Data
        </button>

        <button
          type="button"
          onClick={() => setExportOpen(previous => !previous)}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary/90"
        >
          <FileSpreadsheet className="size-4" />
          Export XLSX
        </button>

      </div>

    </div>

    <div className="flex flex-wrap gap-2 pt-3">

      <Badge variant="outline">
        Total: {mysqlTotal.toLocaleString("id-ID")} records
      </Badge>

      <Badge variant="secondary">
        50 records per halaman
      </Badge>

    </div>

  </CardHeader>

  <CardContent>

  {/* ========================================== */}
  {/* EXPORT XLSX PANEL */}
  {/* ========================================== */}

  {exportOpen && (

    <div className="mb-6 space-y-5 rounded-lg border p-4">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <h3 className="font-semibold">
            Export Data PM2120 ke Excel
          </h3>

          <p className="text-sm text-muted-foreground">
            Pilih periode, parameter, dan tarif listrik.
          </p>

        </div>

        <button
          type="button"
          onClick={() => setExportOpen(false)}
          disabled={exporting}
          className="rounded-md border px-3 py-2 text-sm hover:bg-muted"
        >
          Tutup
        </button>

      </div>

      {/* DATE RANGE */}

      <div className="space-y-3">

        <h4 className="text-sm font-semibold">
          1. Periode Pengambilan Data
        </h4>

        <div className="grid gap-3 md:grid-cols-2">

          <label className="space-y-1">

            <span className="text-sm font-medium">
              Tanggal dan Waktu Mulai
            </span>

            <input
              type="datetime-local"
              step="1"
              value={exportFrom}
              onChange={(event) =>
                setExportFrom(event.target.value)
              }
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            />

          </label>

          <label className="space-y-1">

            <span className="text-sm font-medium">
              Tanggal dan Waktu Selesai
            </span>

            <input
              type="datetime-local"
              step="1"
              value={exportTo}
              onChange={(event) =>
                setExportTo(event.target.value)
              }
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            />

          </label>

        </div>

        <p className="text-xs text-muted-foreground">
          Seluruh waktu diperlakukan sebagai WIB (UTC+7).
          Waktu mulai dan selesai termasuk dalam rentang pengambilan data.
        </p>

      </div>

      <div className="border-t" />

      {/* SELECT PARAMETERS */}

      <div className="space-y-3">

        <div className="flex flex-wrap items-center justify-between gap-2">

          <div>

            <h4 className="text-sm font-semibold">
              2. Parameter Pengukuran
            </h4>

            <p className="text-xs text-muted-foreground">
              {selectedExportFields.length} parameter dipilih.
            </p>

          </div>

          <div className="flex gap-2">

            <button
              type="button"
              disabled={exporting}
              onClick={() =>
                setSelectedExportFields(
                  EXPORT_FIELD_GROUPS.flatMap(
                    group =>
                      group.fields.map(field => field.key)
                  )
                )
              }
              className="rounded-md border px-2 py-1.5 text-xs hover:bg-muted"
            >
              Pilih Semua
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={() => setSelectedExportFields([])}
              className="rounded-md border px-2 py-1.5 text-xs hover:bg-muted"
            >
              Hapus Pilihan
            </button>

          </div>

        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">

          {EXPORT_FIELD_GROUPS.map((group) => (

            <div
              key={group.title}
              className="rounded-md border p-3"
            >

              <h5 className="mb-3 text-sm font-semibold">
                {group.title}
              </h5>

              <div className="space-y-2">

                {group.fields.map((field) => (

                  <label
                    key={field.key}
                    className="flex cursor-pointer items-center gap-2 text-sm"
                  >

                    <input
                      type="checkbox"
                      checked={selectedExportFields.includes(
                        field.key
                      )}
                      disabled={exporting}
                      onChange={() =>
                        toggleExportField(field.key)
                      }
                      className="size-4 accent-primary"
                    />

                    <span>
                      {field.label}
                    </span>

                    <span className="text-xs text-muted-foreground">
                      ({field.unit})
                    </span>

                  </label>

                ))}

              </div>

            </div>

          ))}

        </div>

        <p className="text-xs text-muted-foreground">
          Timestamp selalu disertakan. Parameter yang tidak terbaca
          akan ditampilkan sebagai sel kosong, bukan angka nol.
        </p>

      </div>

      {/* TARIFF */}

      {hasEnergySelected && (

        <>

          <div className="border-t" />

          <div className="space-y-3">

            <h4 className="text-sm font-semibold">
              3. Tarif Listrik PLN
            </h4>

            <label className="block max-w-md space-y-1">

              <span className="text-sm font-medium">
                Harga per kWh (Rupiah)
              </span>

              <input
                type="number"
                min="0"
                step="0.01"
                value={exportTariff}
                onChange={(event) =>
                  setExportTariff(event.target.value)
                }
                disabled={exporting}
                placeholder="Contoh: 1699.53"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />

            </label>

            <div className="rounded-md bg-muted/50 p-3 text-sm">

              <p>
                Tarif dari pengaturan PM2120:
                {" "}
                <strong>
                  {alertSettings.energyTariffPerKwh.trim() !== "" &&
                    Number.isFinite(
                      Number(alertSettings.energyTariffPerKwh)
                    )
                      ? formatRupiah(
                          Number(alertSettings.energyTariffPerKwh)
                        )
                      : "Belum dikonfigurasi"}
                </strong>
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                Tarif default mengikuti pengaturan PM2120.
                Tarif ini dapat diubah khusus untuk ekspor ini
                tanpa mengubah konfigurasi utama.
              </p>

            </div>

          </div>

        </>

      )}

      {/* CALCULATION INFORMATION */}

      {hasEnergySelected && (

        <div className="rounded-md border border-primary/20 bg-muted/30 p-3">

          <h4 className="mb-1 text-sm font-semibold">
            Metode Perhitungan Biaya
          </h4>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Biaya setiap interval dihitung dari selisih Active
            Energy Total antara dua record berurutan, dikalikan
            tarif PLN. Record pertama menggunakan baseline sebelum
            periode ekspor jika tersedia.
          </p>

        </div>

      )}

      {/* ERROR */}

      {exportError && (

        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {exportError}
        </div>

      )}

      {/* PROGRESS */}

      {exportProgress && (

        <div className="rounded-md bg-muted p-3 text-sm">

          {exportProgress}

        </div>

      )}

      {/* ACTION */}

      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">

        <button
          type="button"
          disabled={exporting}
          onClick={() => setExportOpen(false)}
          className="rounded-md border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          Batal
        </button>

        <button
          type="button"
          disabled={
            exporting ||
            selectedExportFields.length === 0
          }
          onClick={handleExportXlsx}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >

          <FileSpreadsheet className="size-4" />

          {exporting
            ? "Memproses..."
            : "Buat File Excel"}

        </button>

      </div>

    </div>

  )}


    {mysqlError && (
      <div className="rounded-md border border-destructive/30 p-3 text-sm text-destructive">
        Gagal mengambil data MySQL: {mysqlError}
      </div>
    )}

    {mysqlLoading && mysqlRows.length === 0 && (
      <div className="py-10 text-center text-sm text-muted-foreground">
        Memuat data dari database MySQL...
      </div>
    )}

    {!mysqlLoading &&
      !mysqlError &&
      mysqlRows.length === 0 && (
        <div className="py-10 text-center text-sm text-muted-foreground">
          Belum ada data pengukuran di database.
        </div>
    )}

    {mysqlRows.length > 0 && (

      <Table className="min-w-[2200px]">

        <TableCaption>
          Histori pengukuran PM2120 dari database MySQL.
        </TableCaption>

        <TableHeader>

          <TableRow>

            <TableHead>Waktu Ukur</TableHead>
            <TableHead>Waktu Diterima</TableHead>

            <TableHead>V L1-N</TableHead>
            <TableHead>V L2-N</TableHead>
            <TableHead>V L3-N</TableHead>
            <TableHead>V L1-L2</TableHead>
            <TableHead>V L2-L3</TableHead>
            <TableHead>V L3-L1</TableHead>

            <TableHead>I L1</TableHead>
            <TableHead>I L2</TableHead>
            <TableHead>I L3</TableHead>
            <TableHead>I Neutral</TableHead>

            <TableHead>P L1</TableHead>
            <TableHead>P L2</TableHead>
            <TableHead>P L3</TableHead>
            <TableHead>P Total</TableHead>

            <TableHead>Energy</TableHead>

            <TableHead>PF L1</TableHead>
            <TableHead>PF L2</TableHead>
            <TableHead>PF L3</TableHead>
            <TableHead>PF Total</TableHead>

          </TableRow>

        </TableHeader>

        <TableBody>

          {mysqlRows.map((row) => {

            const e = row.electrical;

            const values = [

              formatValue(e.voltage.l1n, 1),
              formatValue(e.voltage.l2n, 1),
              formatValue(e.voltage.l3n, 1),
              formatValue(e.voltage.l12, 1),
              formatValue(e.voltage.l23, 1),
              formatValue(e.voltage.l31, 1),

              formatValue(e.current.l1),
              formatValue(e.current.l2),
              formatValue(e.current.l3),
              formatValue(e.current.neutral),

              formatValue(e.activePower.l1, 3),
              formatValue(e.activePower.l2, 3),
              formatValue(e.activePower.l3, 3),
              formatValue(e.activePower.total, 3),

              formatValue(e.activeEnergyTotal, 3),

              formatValue(e.truePowerFactor.l1, 3),
              formatValue(e.truePowerFactor.l2, 3),
              formatValue(e.truePowerFactor.l3, 3),
              formatValue(e.truePowerFactor.total, 3),

            ];

            return (

              <TableRow key={row.id}>

                <TableCell className="whitespace-nowrap">
                  {formatDateTime(row.timestamp)}
                </TableCell>

                <TableCell className="whitespace-nowrap">
                  {formatDateTime(row.receivedAt)}
                </TableCell>

                {values.map((value, index) => (

                  <TableCell
                    key={index}
                    className="text-right tabular-nums"
                  >
                    {value}
                  </TableCell>

                ))}

              </TableRow>

            );

          })}

        </TableBody>

      </Table>

    )}

    {/* PAGINATION */}

    <div className="mt-5 flex flex-col justify-between gap-3 border-t pt-4 sm:flex-row sm:items-center">

      <p className="text-sm text-muted-foreground">
        Halaman {mysqlPage} dari {mysqlTotalPages}
        {" | "}
        Total {mysqlTotal.toLocaleString("id-ID")} records
      </p>

      <div className="flex items-center gap-2">

        <button
          type="button"
          disabled={mysqlPage <= 1 || mysqlLoading}
          onClick={() => setMysqlPage((p) => p - 1)}
          className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm hover:bg-muted disabled:opacity-40"
        >
          <ChevronLeft className="size-4" />
          Sebelumnya
        </button>

        <button
          type="button"
          disabled={
            mysqlPage >= mysqlTotalPages ||
            mysqlLoading ||
            mysqlTotal === 0
          }
          onClick={() => setMysqlPage((p) => p + 1)}
          className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm hover:bg-muted disabled:opacity-40"
        >
          Berikutnya
          <ChevronRight className="size-4" />
        </button>

      </div>

    </div>

  </CardContent>

</Card>



      {/* ================================== */}
      {/* FOOTER */}
      {/* ================================== */}

      <div className="border-t pt-4 text-xs text-muted-foreground">

        Device ID: {DEVICE_ID}

        {" | "}

        Data source: MQTT / Backend / Socket.IO

        {" | "}

        {isOnline
          ? "Live monitoring active"
          : "No recent telemetry"}

      </div>

    </div>

  );
}