import { Badge } from "@/components/ui/badge";

import { MotorStatusCard } from "@/components/dashboard/MotorStatusCard";
import { ElectricalOverview } from "@/components/dashboard/ElectricalOverview";
import { PhaseMonitoring } from "@/components/dashboard/PhaseMonitoring";
import { ContactorStatus } from "@/components/dashboard/ContactorStatus";

import { mockMotorData } from "@/data/mockData";

import { VoltageChart } from "@/components/charts/VoltageChart";
import { CurrentChart } from "@/components/charts/CurrentChart";
import { PowerChart } from "@/components/charts/PowerChart";

import { useMotorSimulation } from "@/hooks/useMotorSimulation";
import { useMotorRealtime } from "@/hooks/useMotorRealtime";

export default function Dashboard() {
  const chartHistory = useMotorSimulation();
  
  const {
    motor: realtimeMotor,
    connected,
  } = useMotorRealtime("MOTOR-001");

  const motor = realtimeMotor ?? mockMotorData;

  return (
    <div className="space-y-6">

      {/* Dashboard Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Motor Dashboard
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Three-Phase Star–Delta Motor Monitoring
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {motor.deviceId}
          </Badge>

          <Badge
            variant={connected ? "default" : "destructive"}
          >
            <span
              className={`mr-2 inline-block size-2 rounded-full ${
                connected ? "bg-green-400" : "bg-white"
              }`}
            />

            {connected
              ? "Backend Connected"
              : "Backend Disconnected"}
          </Badge>

          <Badge
            variant={realtimeMotor ? "default" : "secondary"}
          >
            {realtimeMotor
              ? "MQTT DATA"
              : "SIMULATION MODE"}
          </Badge>
        </div>
      </div>

      {/* Overview */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MotorStatusCard status={motor.motorState} />

        <ElectricalOverview data={motor.electrical} />
      </section>

      {/* Phase Monitoring */}
      <section>
        <PhaseMonitoring
          voltage={motor.electrical.voltage}
          current={motor.electrical.current}
        />
      </section>

      {/* Contactor Monitoring */}
      <section>
        <ContactorStatus
          contactors={motor.contactors}
        />
      </section>

      {/* Real-Time Electrical Charts */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">
            Real-Time Electrical Charts
          </h2>

          <p className="text-sm text-muted-foreground">
            Live simulation of three-phase electrical parameters
          </p>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <VoltageChart data={chartHistory} />

          <CurrentChart data={chartHistory} />
        </div>

        <div className="grid gap-4">
          <PowerChart data={chartHistory} />
        </div>
      </section>
    </div>
  );
}