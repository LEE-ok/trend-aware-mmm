import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AnalysisHeading } from "@/components/analysis-ui";
import { DemoNavigation } from "@/components/demo-navigation";
import { DemoReport } from "@/components/demo-report";

export const metadata: Metadata = { title: "예시 예산 보고서" };

export default function ReportsPage() {
  return <article className="mx-auto max-w-6xl">
    <AnalysisHeading title="예시 예산 보고서">
      예시 배분안을 고르면 채널별 비중과 예상 매출을 한 장으로 확인할 수 있습니다.
    </AnalysisHeading>
    <DemoNavigation current="reports" />
    <Link href="/campaigns/" className="btn mb-5 print:hidden">내 캠페인 보고서 열기</Link>
    <Suspense fallback={<p role="status">예시 보고서를 불러오고 있습니다.</p>}><DemoReport /></Suspense>
  </article>;
}
