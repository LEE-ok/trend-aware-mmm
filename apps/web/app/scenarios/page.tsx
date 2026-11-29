import type { Metadata } from "next";
import { AnalysisHeading } from "@/components/analysis-ui";
import { RecordedSource } from "@/components/mmm-shared";
import { ScenarioResults } from "@/components/scenario-results";

export const metadata: Metadata = { title: "시나리오 비교" };
export default function ScenariosPage() { return <>
  <AnalysisHeading english="Scenario Lab · Demo" title="Demo 시나리오 비교">기존 Demo 분석의 예산 이동 사례를 살펴봅니다. 직접 저장한 사용자 배분안의 성과를 예측하거나 비교하는 화면은 아닙니다.</AnalysisHeading>
  <details className="mb-6 text-sm text-slate-600"><summary className="cursor-pointer">Demo 분석 조건 및 출처</summary><div className="mt-4"><RecordedSource source="docs/scenario-results.md" /></div></details>
  <ScenarioResults />
</>; }
