import type { Metadata } from "next";
import { WorkspaceOverview } from "@/components/workspace-overview";
import { demoDataset } from "@/lib/demo-dataset";

export const metadata: Metadata = { title: "작업실 홈" };

export default function HomePage() {
  return <WorkspaceOverview demo={demoDataset} />;
}
