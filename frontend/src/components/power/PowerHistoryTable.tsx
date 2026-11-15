import { useState } from "react";

import {
  ChevronLeft,
  ChevronRight,
  Database,
} from "lucide-react";

import { Button } from "@/components/ui/button";

import type {
  PowerHistoryRecord,
} from "@/types/power";

interface PowerHistoryTableProps {
  data: PowerHistoryRecord[];
  loading: boolean;
  error: string | null;
}

const PAGE_SIZE = 10;

function formatDate(timestamp: string) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function formatNumber(
  value: number,
  decimals = 2
) {
  return value.toLocaleString("id-ID", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function PowerHistoryTable({
  data,
  loading,
  error,
}: PowerHistoryTableProps) {
  const [page, setPage] = useState(1);

  const totalPages = Math.max(
    1,
    Math.ceil(data.length / PAGE_SIZE)
  );

  const currentPage = Math.min(
    page,
    totalPages
  );

  const startIndex =
    (currentPage - 1) * PAGE_SIZE;

  const pageData = data.slice(
    startIndex,
    startIndex + PAGE_SIZE
  );

  return (
    <div className="rounded-xl border bg-card">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-primary/10 p-2">
            <Database
              className="text-primary"
              size={20}
            />
          </div>

          <div>
            <h3 className="font-semibold">
              Measurement History
            </h3>

            <p className="text-sm text-muted-foreground">
              Historical electrical measurements
              stored in MySQL
            </p>
          </div>
        </div>

        <span className="text-xs text-muted-foreground">
          {data.length} records
        </span>
      </div>

      {/* Error */}
      {error && (
        <div className="border-b p-4 text-sm text-destructive">
          Failed to load history: {error}
        </div>
      )}

      {/* Table */}
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[1050px] text-sm">
          <thead className="border-b bg-muted/40">
            <tr className="text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">
                No.
              </th>

              <th className="px-4 py-3 font-medium">
                Measurement Time
              </th>

              <th className="px-4 py-3 font-medium">
                Voltage
              </th>

              <th className="px-4 py-3 font-medium">
                Current
              </th>

              <th className="px-4 py-3 font-medium">
                Power
              </th>

              <th className="px-4 py-3 font-medium">
                Energy
              </th>

              <th className="px-4 py-3 font-medium">
                Frequency
              </th>

              <th className="px-4 py-3 font-medium">
                PF
              </th>

              <th className="px-4 py-3 font-medium">
                Received At
              </th>
            </tr>
          </thead>

          <tbody>
            {loading && data.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="px-4 py-10 text-center text-muted-foreground"
                >
                  Loading measurement history...
                </td>
              </tr>
            ) : pageData.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="px-4 py-10 text-center text-muted-foreground"
                >
                  No measurement history available.
                </td>
              </tr>
            ) : (
              pageData.map((record, index) => {
                const electrical =
                  record.electrical;

                return (
                  <tr
                    key={record.id}
                    className="border-b transition-colors hover:bg-muted/40 last:border-0"
                  >
                    <td className="px-4 py-3 text-muted-foreground">
                      {startIndex + index + 1}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      {formatDate(
                        record.timestamp
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {formatNumber(
                        electrical.voltage,
                        1
                      )}{" "}
                      V
                    </td>

                    <td className="px-4 py-3">
                      {formatNumber(
                        electrical.current,
                        3
                      )}{" "}
                      A
                    </td>

                    <td className="px-4 py-3">
                      {formatNumber(
                        electrical.activePower,
                        1
                      )}{" "}
                      W
                    </td>

                    <td className="px-4 py-3">
                      {formatNumber(
                        electrical.energy,
                        3
                      )}{" "}
                      kWh
                    </td>

                    <td className="px-4 py-3">
                      {formatNumber(
                        electrical.frequency,
                        1
                      )}{" "}
                      Hz
                    </td>

                    <td className="px-4 py-3">
                      {formatNumber(
                        electrical.powerFactor,
                        2
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {formatDate(
                        record.receivedAt
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
        <p className="text-xs text-muted-foreground">
          Page {currentPage} of {totalPages}
          {" · "}
          Showing {pageData.length} of{" "}
          {data.length} records
        </p>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage <= 1}
            onClick={() =>
              setPage(currentPage - 1)
            }
          >
            <ChevronLeft size={16} />
            Previous
          </Button>

          <Button
            variant="outline"
            size="sm"
            disabled={
              currentPage >= totalPages
            }
            onClick={() =>
              setPage(currentPage + 1)
            }
          >
            Next
            <ChevronRight size={16} />
          </Button>
        </div>
      </div>
    </div>
  );
}
