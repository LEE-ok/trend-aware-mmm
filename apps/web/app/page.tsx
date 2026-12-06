import { BudgetSimulator } from "@/components/budget-simulator";
import { demoDataset } from "@/lib/demo-dataset";
export default function HomePage() { return <BudgetSimulator config={demoDataset} />; }
