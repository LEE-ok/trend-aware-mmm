import type { Metadata } from "next";
import { BudgetWorkspace } from "@/components/simulator/budget-workspace";
import { demoDataset } from "@/lib/demo-dataset";
export const metadata: Metadata = { title: "광고 예산 설계" };
export default function SimulatorPage() { return <BudgetWorkspace demo={demoDataset} />; }
