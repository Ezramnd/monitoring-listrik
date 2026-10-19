import {
  Activity,
  AlertTriangle,
  Power,
  RotateCw,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";

import type { MotorState } from "@/types/motor";

interface MotorStatusCardProps {
  status: MotorState;
}

const statusConfig = {
  OFF: {
    label: "Motor Off",
    color: "text-slate-400",
    badge: "secondary" as const,
    icon: Power,
  },

  STARTING_STAR: {
    label: "Starting Star",
    color: "text-blue-400",
    badge: "default" as const,
    icon: RotateCw,
  },

  TRANSITION: {
    label: "Transition",
    color: "text-amber-400",
    badge: "secondary" as const,
    icon: Activity,
  },

  RUNNING_DELTA: {
    label: "Running Delta",
    color: "text-green-400",
    badge: "default" as const,
    icon: RotateCw,
  },

  FAULT: {
    label: "Motor Fault",
    color: "text-red-400",
    badge: "destructive" as const,
    icon: AlertTriangle,
  },

  UNKNOWN: {
    label: "Unknown",
    color: "text-slate-400",
    badge: "outline" as const,
    icon: AlertTriangle,
  },
};

export function MotorStatusCard({
  status,
}: MotorStatusCardProps) {
  const config = statusConfig[status];

  const Icon = config.icon;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-sm">
          Motor Status

          <Icon className={`size-5 ${config.color}`} />
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className={`text-2xl font-bold ${config.color}`}>
          {config.label}
        </div>

        <Badge variant={config.badge}>
          {status.replaceAll("_", " ")}
        </Badge>

        <p className="text-xs text-muted-foreground">
          Star–Delta Motor Operation
        </p>
      </CardContent>
    </Card>
  );
}