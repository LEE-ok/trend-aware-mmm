"use client";

import Link from "next/link";
import { AnalysisHeading, Panel } from "@/components/analysis-ui";
import { NavIcon } from "@/components/navigation";
import { useBudgetProjects } from "@/components/simulator/use-budget-projects";
import type { SimulatorConfig } from "@/lib/simulator";

export function WorkspaceOverview({ demo }: { demo: SimulatorConfig }) {
  const projects = useBudgetProjects(demo);

  return <div className="mx-auto max-w-6xl">
    <AnalysisHeading title="마케팅 예산 작업실">
      내 광고 예산을 설계하거나 실제 캠페인 성과를 분석하세요.
    </AnalysisHeading>
    <div className="mb-6 grid gap-4 md:grid-cols-2">
      <section className="start-card start-card-primary" aria-labelledby="start-own">
        <span className="start-icon"><NavIcon name="data" /></span>
        <h2 id="start-own">내 파일로 시작</h2>
        <p>예산 엑셀을 가져와 두 배분안을 비교하거나, 실적 CSV로 채널별 CPC·CPR·ROAS를 확인하세요.</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/data/" className="btn btn-primary">예산 엑셀 가져오기</Link>
          <Link href="/campaigns/#campaign-import" className="btn">캠페인 CSV 가져오기</Link>
        </div>
      </section>
      <section className="start-card" aria-labelledby="start-demo">
        <span className="start-icon"><NavIcon name="layers" /></span>
        <h2 id="start-demo">예시로 체험</h2>
        <p>Retail Media 예산을 조정하거나, 채널 간 광고비 이동이 예상 매출에 어떤 차이를 만드는지 살펴보세요.</p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/simulator/?project=${demo.datasetId}`} className="btn">예시 예산 편집</Link>
          <Link href="/scenarios/#demo-forecast" className="btn">예시 매출 비교</Link>
        </div>
      </section>
    </div>
    <Panel title="최근 예산 프로젝트" note="이 계정으로 이 브라우저에서 최근 열거나 가져온 프로젝트입니다.">
      {projects.unavailable ? <p role="alert" className="text-sm text-amber-900">브라우저에 저장한 프로젝트를 읽을 수 없습니다.</p>
        : projects.configs.length ? <ul className="divide-y divide-slate-200">
          {projects.configs.slice(0, 5).map(config => <li key={config.datasetId} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="break-all font-semibold text-slate-900">{config.datasetName}</p>
              <p className="mt-1 text-sm text-slate-600">{config.channels.length}개 채널 · {config.currency} · {config.weeks}주</p>
            </div>
            <Link href={`/simulator/?project=${config.datasetId}`} className="btn" onClick={() => projects.update(config)} aria-label={`${config.datasetName} 계속 편집`}>계속 편집</Link>
          </li>)}
        </ul> : <p className="text-sm leading-6 text-slate-600">예산 엑셀을 가져와 적용하면 여기에서 다시 열 수 있습니다.</p>}
    </Panel>
  </div>;
}
