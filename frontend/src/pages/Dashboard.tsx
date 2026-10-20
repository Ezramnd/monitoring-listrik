import { Badge } from "@/components/ui/badge";

import { MotorStatusCard } from "@/components/dashboard/MotorStatusCard";
import { ElectricalOverview } from "@/components/dashboard/ElectricalOverview";
import { PhaseMonitoring } from "@/components/dashboard/PhaseMonitoring";
import { ContactorStatus } from "@/components/dashboard/ContactorStatus";
import { ConnectionStatus } from "@/components/dashboard/ConnectionStatus";

import { VoltageChart } from "@/components/charts/VoltageChart";
import { CurrentChart } from "@/components/charts/CurrentChart";
import { PowerChart } from "@/components/charts/PowerChart";

import { useMotorRealtime } from "@/hooks/useMotorRealtime";

import { validateMotorContactors } from "@/lib/motorValidation";
import { useEffect } from "react";
import { useMqttStatus } from "@/hooks/useMqttStatus";

export default function Dashboard() {
  useEffect(() => {
      console.log("[Dashboard] Mounted");

      return () => {
        console.log("[Dashboard] Unmounted");
      };
    }, []);

  const {
    motor,
    history,
    connected,
    deviceStatus,
    lastSeen,
  } = useMotorRealtime("MOTOR-001");

  const mqttStatus = useMqttStatus();

  const hasLiveData =
  motor !== null &&
  connected &&
  mqttStatus?.connected === true &&
  deviceStatus === "ONLINE";
  
  const validation = hasLiveData
    ? validateMotorContactors(
        motor.motorState,
        motor.contactors
      )
    : null;

  

  return (
    <div className="space-y-6">
      {/* Heading */}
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
            MOTOR-001
          </Badge>

          <Badge variant="secondary">
            MQTT REALTIME
          </Badge>
        </div>
      </div>

      {/* Connection Status */}
      <ConnectionStatus
        backendConnected={connected}
        mqttStatus={mqttStatus}
        deviceStatus={
          connected && mqttStatus?.connected
            ? deviceStatus
            : "UNKNOWN"
        }
        lastSeen={lastSeen}
      />

      {/* Validation Alert */}
      {validation && !validation.valid && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-400"
        >
          {validation.message}
        </div>
      )}

      {/* Electrical Overview */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MotorStatusCard
          status={
            hasLiveData
              ? motor.motorState
              : "UNKNOWN"
          }
        />

        {hasLiveData ? (
          <ElectricalOverview data={motor.electrical} />
        ) : (
          <>
            {[
              "Active Power",
              "Power Factor",
              "Frequency",
            ].map((title) => (
              <div
                key={title}
                className="rounded-xl border border-border bg-card p-6"
              >
                <p className="text-sm text-muted-foreground">
                  {title}
                </p>

                <p className="mt-4 text-2xl font-bold">
                  —
                </p>
              </div>
            ))}
          </>
        )}
      </section>

      {/* Phase Monitoring */}
      {hasLiveData ? (
        <PhaseMonitoring
          voltage={motor.electrical.voltage}
          current={motor.electrical.current}
        />
      ) : (
        <div className="rounded-xl border border-border bg-card p-6">
          <h2 className="font-semibold">
            Three-Phase Monitoring
          </h2>

          <p className="mt-3 text-sm text-muted-foreground">
            Waiting for valid telemetry...
          </p>
        </div>
      )}

      {/* Contactor Status */}
      {hasLiveData ? (
        <ContactorStatus
          contactors={motor.contactors}
        />
      ) : (
        <div className="rounded-xl border border-border bg-card p-6">
          <h2 className="font-semibold">
            Star–Delta Contactor Status
          </h2>

          <p className="mt-3 text-sm text-muted-foreground">
            Contactor state is unknown.
          </p>
        </div>
      )}

      {/* Real-Time Charts */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">
            Real-Time Electrical Charts
          </h2>

          <p className="text-sm text-muted-foreground">
            Data received from MQTT telemetry
          </p>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <VoltageChart data={history} />
          <CurrentChart data={history} />
        </div>

        <PowerChart data={history} />
      </section>
    </div>
  );
}