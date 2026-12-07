import { BudgetWorkspace } from "@/components/simulator/budget-workspace";
import { demoDataset } from "@/lib/demo-dataset";
export default function HomePage() { return <BudgetWorkspace demo={demoDataset} />; }
