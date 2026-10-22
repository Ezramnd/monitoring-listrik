import type { ChartRange } from "@/types/power";

interface PowerRangeSelectorProps {
  value: ChartRange;
  onChange: (range: ChartRange) => void;
}

const ranges: {
  label: string;
  value: ChartRange;
}[] = [
  {
    label: "1 Hour",
    value: "1h",
  },
  {
    label: "24 Hours",
    value: "24h",
  },
  {
    label: "7 Days",
    value: "7d",
  },
  {
    label: "30 Days",
    value: "30d",
  },
];

export function PowerRangeSelector({
  value,
  onChange,
}: PowerRangeSelectorProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {ranges.map((range) => (
        <button
          key={range.value}
          type="button"
          onClick={() => onChange(range.value)}
          aria-pressed={value === range.value}
          className={
            value === range.value
              ? "rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
              : "rounded-lg border bg-background px-4 py-2 text-sm font-medium hover:bg-accent"
          }
        >
          {range.label}
        </button>
      ))}
    </div>
  );
}