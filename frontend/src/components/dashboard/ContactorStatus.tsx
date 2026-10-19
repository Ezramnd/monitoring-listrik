import { CircuitBoard } from "lucide-react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";

import type { ContactorState } from "@/types/motor";

interface ContactorStatusProps {
  contactors: ContactorState;
}

export function ContactorStatus({
  contactors,
}: ContactorStatusProps) {
  const contactorList = [
    {
      id: "KM1",
      name: "Main Contactor",
      active: contactors.main,
    },
    {
      id: "KM2",
      name: "Star Contactor",
      active: contactors.star,
    },
    {
      id: "KM3",
      name: "Delta Contactor",
      active: contactors.delta,
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CircuitBoard className="size-5 text-blue-400" />
          Star–Delta Contactor Status
        </CardTitle>
      </CardHeader>

      <CardContent>
        <div className="grid gap-4 md:grid-cols-3">
          {contactorList.map((contactor) => (
            <div
              key={contactor.id}
              className="rounded-xl border border-border bg-muted/20 p-5"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  {contactor.id}
                </span>

                <span
                  className={`size-3 rounded-full ${
                    contactor.active
                      ? "bg-green-500 shadow-[0_0_12px_rgba(34,197,94,0.5)]"
                      : "bg-slate-600"
                  }`}
                />
              </div>

              <p className="mt-2 text-sm text-muted-foreground">
                {contactor.name}
              </p>

              <div className="mt-4">
                <Badge
                  variant={
                    contactor.active
                      ? "default"
                      : "secondary"
                  }
                >
                  {contactor.active ? "ACTIVE" : "INACTIVE"}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
