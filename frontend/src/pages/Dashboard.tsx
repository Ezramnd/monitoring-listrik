import { Badge } from "@/components/ui/badge";

import { MotorStatusCard } from "@/components/dashboard/MotorStatusCard";
import { ElectricalOverview } from "@/components/dashboard/ElectricalOverview";
import { PhaseMonitoring } from "@/components/dashboard/PhaseMonitoring";
import { ContactorStatus } from "@/components/dashboard/ContactorStatus";

import { mockMotorData } from "@/data/mockData";

export default function Dashboard() {
  const motor = mockMotorData;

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

        <div className="flex items-center gap-2">
          <Badge variant="outline">
            {motor.deviceId}
          </Badge>

          <Badge variant="secondary">
            SIMULATION MODE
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

    </div>
  );
}