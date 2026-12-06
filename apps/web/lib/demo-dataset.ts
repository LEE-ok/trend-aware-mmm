import recorded from "@/data/mmm-results.json";
import { createSimulatorConfig, type SimulatorConfig } from "@/lib/simulator";

// Adapt recorded allocations only; no revenue or posterior outcomes reach the editor.
const recordedAllocation = createSimulatorConfig(recorded);
export const demoDataset: SimulatorConfig = {
  ...recordedAllocation,
  datasetId: "retail-demo-v1",
  datasetName: "Retail Media Demo",
  currency: "USD",
  channels: recordedAllocation.channels.map((channel, i) => ({
    ...channel,
    label: ["다이렉트 메일", "소셜 미디어", "TV · 전통 영상", "디지털 영상", "검색 광고"][i],
  })),
};
