import type { ReactNode } from "react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../ui/card";

interface PowerMetricCardProps {
  title: string;
  value: number | null;
  unit: string;
  icon: ReactNode;
  decimals?: number;
}

export function PowerMetricCard({
  title,
  value,
  unit,
  icon,
  decimals = 2,
}: PowerMetricCardProps) {
  const formattedValue =
    value === null
      ? "--"
      : value.toFixed(decimals);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>

        <div className="text-muted-foreground">
          {icon}
        </div>
      </CardHeader>

      <CardContent>
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold tracking-tight">
            {formattedValue}
          </span>

          <span className="text-sm text-muted-foreground">
            {unit}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}