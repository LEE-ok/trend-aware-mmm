import { DemoNavigation } from "@/components/demo-navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { AnalysisHeading } from "@/components/analysis-ui";
import { RecordedSource } from "@/components/mmm-shared";
import { SavedPlanComparison } from "@/components/saved-plan-comparison";
import { ScenarioResults } from "@/components/scenario-results";
import { demoDataset } from "@/lib/demo-dataset";

export const metadata: Metadata = { title: "광고 예산안 비교" };

export default function ScenariosPage() {
  return <div className="mx-auto max-w-6xl">
    <AnalysisHeading title="광고 예산안 비교">
      기준안과 대안을 나란히 놓고, 총예산과 채널별 광고비가 얼마나 달라지는지 확인하세요.
    </AnalysisHeading>
    <nav aria-label="예산안 비교 화면 바로가기" className="mb-6 flex flex-wrap gap-3">
      <Link href="#my-plans" className="btn btn-primary">내 예산안 비교</Link>
      <Link href="#demo-forecast" className="btn">예시 매출 예측 사례</Link>
    </nav>
    <section id="my-plans" className="mb-12 scroll-mt-20" aria-label="내 예산안 비교">
      <SavedPlanComparison config={demoDataset} />
    </section>
    <section id="demo-forecast" className="scroll-mt-20 border-t border-slate-200 pt-8" aria-labelledby="demo-title">
      <h2 id="demo-title" className="text-2xl font-bold tracking-tight text-slate-950">예시 매출 예측 사례</h2>
      <p className="mb-5 mt-2 max-w-3xl text-sm leading-6 text-slate-600">
        총 광고예산 1,620만 USD를 유지한 채 우편 광고비 일부를 다른 채널로 옮긴 사례입니다. 예시 데이터로 계산해 둔 13주 매출 예측입니다.
      </p>
      <DemoNavigation current="scenarios" />
      <ScenarioResults />
      <details className="mt-5 text-sm text-slate-600">
        <summary className="cursor-pointer font-medium">예시 분석 조건 및 출처</summary>
        <div className="mt-4"><RecordedSource source="docs/scenario-results.md" /></div>
      </details>
    </section>
  </div>;
}
