import { DemoNavigation } from "@/components/demo-navigation";
import type { Metadata } from "next";
import { AnalysisHeading } from "@/components/analysis-ui";
import { RecordedSource } from "@/components/mmm-shared";
import { OptimizationResults } from "@/components/optimization-results";

export const metadata: Metadata = { title: "예산 최적화" };
export default function OptimizationPage() { return <>
  <AnalysisHeading title="예시 추천 배분">예시 데이터의 기존 분석 결과를 확인합니다. 사용자 목표·제약을 반영한 신규 최적화는 아직 지원하지 않습니다.</AnalysisHeading>
    <DemoNavigation current="optimization" />
  <details className="mb-6 text-sm text-slate-600"><summary className="cursor-pointer">예시 분석 조건 및 출처</summary><div className="mt-4"><RecordedSource source="docs/optimization.md" /></div></details>
  <OptimizationResults />
</>; }
