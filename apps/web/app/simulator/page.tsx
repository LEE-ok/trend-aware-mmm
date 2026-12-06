import type { Metadata } from "next";
import { BudgetSimulator } from "@/components/budget-simulator";
import { demoDataset } from "@/lib/demo-dataset";
export const metadata: Metadata = { title: "Budget Simulator" };
export default function SimulatorPage() { return <BudgetSimulator config={demoDataset} />; }
