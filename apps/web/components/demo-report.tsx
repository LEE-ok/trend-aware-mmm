"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { DataTable, Metric, Panel } from "@/components/analysis-ui";
import { ModelSelect } from "@/components/mmm-shared";
import { PrintReportButton } from "@/components/print-report-button";
import { dashboard, periodLabel } from "@/lib/dashboard-data";
import { fixed, interval, modelLabel, results, signed } from "@/lib/mmm-results";

const labelByChannel = new Map(dashboard.channels.map(channel => [channel.id.replace("mdsp_", "").toUpperCase(), channel.label]));

export function DemoReport() {
  const params = useSearchParams();
  const plan = results.optimization_plans.find(item => item.id === params.get("plan"))
    ?? results.optimization_plans.find(item => item.id === results.default_optimization)!;
  const totalShare = Math.round(plan.shares_pct.reduce((total, value) => total + value, 0) * 10) / 10;
  return <div>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 print:hidden">
      <ModelSelect id="report-plan" label="보고서에 담을 예시 배분안" value={plan.id} options={results.optimization_plans}
        onChange={id => {
          const url = new URL(window.location.href);
          url.searchParams.set("plan", id);
          window.history.replaceState(null, "", url);
        }} />
      <PrintReportButton section="demo-budget" />
    </div>
    <p className="mb-4 text-sm text-slate-600">
      {modelLabel(plan.label)} · 과거 집계 기간 {periodLabel} · 모델 결과 확정일 {results.run_date} · 13주 계획
    </p>
    {plan.extrapolation ? <p role="note" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">디지털 영상(VIDDIG) 광고비가 과거 지출 범위를 넘습니다.</p> : null}
    <div className="mb-6 grid gap-3 sm:grid-cols-3">
      <Metric label="계획 총 광고예산" value={`${fixed(results.budget_million_usd, 1)} 백만 USD`} note="기존안과 추천안에 동일하게 적용" />
      <Metric tone="alternative" label="추천안 예상 매출" value={`${fixed(plan.mean)} 억 USD`} note={`모델 추정 범위(80%) ${interval(plan.interval)} 억 USD`} />
      <Metric label="기존안 대비 예상 매출 차이" value={`${signed(plan.paired_increment, 2)} 억 USD`} note={`모델 추정 범위(80%) ${interval(plan.paired_interval)} 억 USD`} />
    </div>
    <Panel title="채널별 추천 예산 비중" note="최근 13주 기존 배분과 비교 · 선택한 추천안 기준">
      <DataTable caption="기존 배분과 추천 배분의 비중 차이"
        numeric={[1, 2, 3]} headings={["채널", "기존 비중", "추천 비중", "변화"]}
        rows={results.channels.map((channel, i) => [
          labelByChannel.get(channel) ?? channel,
          `${fixed(results.s0_shares_pct[i])}%`,
          `${fixed(plan.shares_pct[i], 1)}%`,
          `${signed(plan.shares_pct[i] - results.s0_shares_pct[i], 2)} %p`,
        ])} />
      {totalShare !== 100 ? <p className="mt-3 text-sm leading-6 text-slate-600">기록된 채널 비중 합계는 반올림으로 {fixed(totalShare, 1)}%입니다.</p> : null}
      <p className="mt-3 text-sm leading-6 text-slate-600">선택한 조건과 예시 데이터로 계산해 둔 모델 추정치입니다.</p>
    </Panel>
    <p className="mt-5 text-sm text-slate-600">
      분석 출처 <Link href="/methodology/" className="font-medium text-teal-800 underline">사용 가이드 및 모델 정보</Link>
    </p>
  </div>;
}
