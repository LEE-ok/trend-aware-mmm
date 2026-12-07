"use client";

import { useSearchParams } from "next/navigation";
import { SavedPlanComparison } from "@/components/saved-plan-comparison";
import type { SimulatorConfig } from "@/lib/simulator";

export function ProjectBudgetReport({ demo }: { demo: SimulatorConfig }) {
  const params = useSearchParams();
  const project = params.get("project") ?? undefined;
  const base = params.get("base") ?? "";
  const target = params.get("target") ?? "";
  return <SavedPlanComparison key={`${project}-${base}-${target}`} config={demo} report initialProject={project} initialBase={base} initialTarget={target} />;
}
