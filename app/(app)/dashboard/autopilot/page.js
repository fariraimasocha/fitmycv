"use client";

import { ProGate } from "@/components/dashboard";
import { AutopilotPanel } from "@/components/autopilot/AutopilotPanel";

export default function AutopilotPage() {
  return (
    <ProGate feature="autopilot" namespace="dashboard.autopilot">
      <AutopilotPanel />
    </ProGate>
  );
}
