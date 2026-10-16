import { Activity, Zap, Gauge, Power } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function App() {
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">
              Star–Delta Motor Monitoring
            </h1>

            <p className="text-muted-foreground">
              Real-time Three-Phase Electrical Monitoring
            </p>
          </div>

          <Badge variant="secondary">
            <Activity className="mr-2 h-4 w-4" />
            OFFLINE
          </Badge>
        </div>

        {/* Monitoring Cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Zap className="h-5 w-5" />
                Voltage
              </CardTitle>
            </CardHeader>

            <CardContent>
              <p className="text-3xl font-bold">
                380.0 V
              </p>
              <p className="text-sm text-muted-foreground">
                Line-to-Line Voltage
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Gauge className="h-5 w-5" />
                Current
              </CardTitle>
            </CardHeader>

            <CardContent>
              <p className="text-3xl font-bold">
                12.5 A
              </p>
              <p className="text-sm text-muted-foreground">
                Three-Phase Current
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                Active Power
              </CardTitle>
            </CardHeader>

            <CardContent>
              <p className="text-3xl font-bold">
                7.2 kW
              </p>
              <p className="text-sm text-muted-foreground">
                Total Active Power
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Power className="h-5 w-5" />
                Motor Status
              </CardTitle>
            </CardHeader>

            <CardContent>
              <p className="text-3xl font-bold">
                OFF
              </p>
              <p className="text-sm text-muted-foreground">
                Star–Delta Starter
              </p>
            </CardContent>
          </Card>

        </div>

        {/* Button Test */}
        <div className="flex justify-end">
          <Button>
            View Monitoring
          </Button>
        </div>

      </div>
    </div>
  );
}

export default App;