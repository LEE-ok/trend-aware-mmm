import type { Metadata } from "next";
import Link from "next/link";
import { AnalysisHeading, Panel } from "@/components/analysis-ui";
import { BudgetWorkspace } from "@/components/simulator/budget-workspace";
import { demoDataset } from "@/lib/demo-dataset";

export const metadata: Metadata = { title: "데이터 관리" };

export default function DataPage() {
  return <div className="mx-auto max-w-6xl">
    <AnalysisHeading title="데이터 관리">
      우리 팀의 채널별 예산 기준을 엑셀로 가져와 광고 예산 설계에 적용하세요.
    </AnalysisHeading>
    <Link href="/campaigns/" className="btn mb-5 print:hidden">실제 캠페인 CSV 가져오기</Link>
    <BudgetWorkspace demo={demoDataset} importFirst />
    <Panel title="엑셀에 넣을 항목">
      <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-slate-700">
        <li>채널마다 한 행씩 작성하고, 채널명과 기존 예산 또는 기존 비중을 넣으세요.</li>
        <li>채널별 최소·최대 금액이나 비중이 있으면 같은 행에 추가하세요.</li>
        <li>미리보기에서 인식한 열, 통화, 계획 기간을 확인한 뒤 적용하세요.</li>
      </ul>
      <p className="mt-3 text-sm text-slate-600">파일은 현재 브라우저에서 처리합니다. 적용한 예산 기준은 계정별로 이 브라우저에 저장됩니다. 광고 예산 설계와 비교 화면에서 다시 선택할 수 있습니다.</p>
      <Link href="/eda/" className="mt-4 inline-block text-sm font-semibold text-teal-800 underline">예시 데이터의 집계와 출처 보기</Link>
    </Panel>
  </div>;
}
