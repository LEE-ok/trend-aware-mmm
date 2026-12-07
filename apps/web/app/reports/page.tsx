import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AnalysisHeading } from "@/components/analysis-ui";
import { DemoNavigation } from "@/components/demo-navigation";
import { ProjectBudgetReport } from "@/components/project-budget-report";
import { demoDataset } from "@/lib/demo-dataset";
import { DemoReport } from "@/components/demo-report";

export const metadata: Metadata = { title: "예시 예산 보고서" };

export default function ReportsPage() {
  return <article className="mx-auto max-w-6xl">
    <AnalysisHeading title="예산 보고서">
      내 예산안의 금액·비중 차이와 Retail Media 예시의 모델 추정치를 확인할 수 있습니다.
    </AnalysisHeading>
    <nav className="mb-5 flex flex-wrap gap-2 print:hidden" aria-label="보고서 유형">
      <Link href="#my-budget-report" className="btn btn-primary">내 예산안 보고서</Link>
      <Link href="#demo-budget-report" className="btn">예시 예산 보고서</Link>
      <Link href="/campaigns/" className="btn">내 캠페인 보고서</Link>
    </nav>
    <section id="my-budget-report" className="mb-8 scroll-mt-20">
      <Suspense fallback={<p role="status">내 예산안 보고서를 불러오는 중입니다.</p>}><ProjectBudgetReport demo={demoDataset} /></Suspense>
    </section>
    <section id="demo-budget-report" className="scroll-mt-20">
      <DemoNavigation current="reports" />
      <Suspense fallback={<p role="status">예시 보고서를 불러오고 있습니다.</p>}><DemoReport /></Suspense>
    </section>
  </article>;
}
