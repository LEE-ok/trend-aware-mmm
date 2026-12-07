"use client";

import Link from "next/link";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { comparisonColors } from "@/lib/chart-colors";
import { DataTable, Metric, Panel } from "@/components/analysis-ui";
import { Extrapolation, ModelSelect } from "@/components/mmm-shared";
import { modelLabel, fixed, interval, results, signed } from "@/lib/mmm-results";

export function OptimizationResults() {
  const [id, setId] = useState(results.default_optimization);
  const plan = results.optimization_plans.find(plan => plan.id === id)!;
  const shares = results.channels.map((channel, i) => ({ channel, baseline: results.s0_shares_pct[i], optimized: plan.shares_pct[i] }));
  const prioritized = shares.map(row => ({ channel: row.channel, change: row.optimized - row.baseline }))
    .toSorted((left, right) => right.change - left.change);
  const biggestIncrease = prioritized[0];
  const biggestDecrease = prioritized[prioritized.length - 1];
  const moveAmount = (points: number) => fixed(Math.abs(points) * results.budget_million_usd / 100);
  return <>
    <ModelSelect id="optimization-model" label="최적화안 선택" value={id} onChange={setId} options={results.optimization_plans} />
    <div className="space-y-6" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-800">{modelLabel(plan.label)} · <Extrapolation active={plan.extrapolation} /></p>
        <Link href={`/reports/?plan=${plan.id}#demo-budget-report`} className="btn btn-primary">이 배분안으로 보고서 보기</Link>
      </div>
      {plan.extrapolation ? <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-950">⚠ 이 배분안의 디지털 영상(VIDDIG) 광고비는 과거 가장 많이 쓴 주의 금액을 넘습니다. 최종 추천안에는 채널별 예산 한도를 적용했습니다.</div> : null}
      <div className="rounded-lg border border-blue-100 bg-blue-50 p-4 text-sm leading-6 text-slate-700">
        <p className="font-semibold text-slate-900">이 예시에서 가장 크게 바뀌는 광고비</p>
        <p>{biggestDecrease.channel}에서 약 {moveAmount(biggestDecrease.change)} 백만 USD를 줄이고,
          {" "}{biggestIncrease.channel}에 약 {moveAmount(biggestIncrease.change)} 백만 USD를 늘립니다.</p>
        <p className="mt-1 text-xs text-slate-600">Retail Media 예시 모델 추정 · 최근 13주 배분 기준 · 13주 계획</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric tone="alternative" label="예상 매출 · 13주 합계" value={`${fixed(plan.mean)} 억 USD`} note={`모델 추정 범위(80%) ${interval(plan.interval)} 억 USD`} />
        <Metric label="기존안 대비 예상 매출 차이" value={`${signed(plan.paired_increment, 2)} 억 USD`} note={`모델 추정 범위(80%) ${interval(plan.paired_interval)} 억 USD`} />
        <Metric label="S0 대비 변화율" value={`${signed(plan.change_pct)}%`} note="문서 기록값 · 동일 모델의 S0 기준" />
        <Metric label="기존안보다 매출이 높을 가능성" value={`${fixed(plan.probability_positive * 100, 2)}%`} note="모델이 계산한 확률 · 실제 성과와 다를 수 있음" />
      </div>
      <Panel title="기존 배분과 추천 배분 비교" note="채널별 광고비 비중(%) · 기존 배분은 최근 13주 기준입니다.">
        <div className="h-80 min-w-0" role="img" aria-label="채널별 S0와 최적 배분 비중 비교. 아래 대체 표에 동일 수치와 변화폭 제공.">
          <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 320 }}>
            <BarChart data={shares} margin={{ top: 10, right: 10, bottom: 15, left: 0 }} accessibilityLayer>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="channel" tick={{ fontSize: 12 }} /><YAxis domain={[0, 60]} width={40} tick={{ fontSize: 12 }} unit="%" />
              <Tooltip formatter={value => `${fixed(Number(value), 2)}%`} /><Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="baseline" name="기존 배분" fill={comparisonColors.baseline} maxBarSize={32} isAnimationActive={false} />
              <Bar dataKey="optimized" name="추천 배분" fill={comparisonColors.alternative} maxBarSize={32} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <DataTable caption="배분 차트 대체 표 · S0 출처: docs/scenario.md · 변화폭은 표시된 문서 비중의 차이" numeric={[1, 2, 3, 4]} headings={["채널", "기존 비중 (%)", "추천 비중 (%)", "변화 (%p)", "채널별 허용 비중 (%)"]} rows={shares.map((row, i) => [row.channel, `${fixed(row.baseline)}%`, `${fixed(row.optimized, 1)}%`, `${signed(row.optimized - row.baseline, 2)} %p`, `${plan.bounds_pct[i][0]} ~ ${plan.bounds_pct[i][1]}%`])} />
        <p className="mt-3 text-xs leading-6 text-slate-500">문서의 반올림 비중을 유지합니다. 예산 한도를 적용한 안 합계는 99.9%이며, 합계를 맞추기 위한 비중 보정은 하지 않았습니다.</p>
      </Panel>
      <Panel title="예상 매출과 기존안 대비 차이" note="모델이 계산한 결과 중 80%가 들어가는 범위입니다.">
        <DataTable caption={`${modelLabel(plan.label)} · 13주 합계 · 억 USD`} numeric={[1, 2]} headings={["지표", "평균 (억 USD)", "80% 구간 (억 USD)"]} rows={[["기존 배분 매출", fixed(plan.s0_mean), interval(plan.s0_interval)], ["추천안 예상 매출", fixed(plan.mean), interval(plan.interval)], ["기존안 대비 예상 매출 차이", signed(plan.paired_increment, 2), interval(plan.paired_interval)]]} />
        <p className="mt-4 text-sm leading-7 text-slate-600">모델은 같은 조건에서 두 예산안의 매출을 계산하고 그 차이를 비교합니다. 이 차이들을 모아 기존안보다 매출이 높을 가능성과 매출 차이의 범위를 계산합니다.</p>
      </Panel>
      <Panel title="채널별 예산 한도와 추천안">
        <div className="space-y-3 text-sm leading-7 text-slate-600">
          <p>최종 추천안은 검색 트렌드와 채널별 예산 한도를 반영합니다. 우편 광고(DM)는 최소 5%를 유지하고, 디지털 영상(VIDDIG)은 과거 주간 최고 지출을 넘지 않도록 최대 8.3%로 제한했습니다. 나머지 채널은 0~60%입니다.</p>
          <p>추천안은 모델이 계산한 평균 매출을 기준으로 골랐습니다. 모델 조건이 달라지면 추천 비중도 달라질 수 있습니다.</p>
          <p>검토한 배분 중에서 선택한 안이므로, 다른 배분이 더 좋은 결과를 낼 수도 있습니다.</p>
          <p className="font-semibold text-slate-900">최적 비중은 모델 추정치이며 실제 매출 증가를 보장하지 않습니다. SEM·VIDTR 중심, DM·SO 축소 방향을 참고하여 운영 검토와 실험으로 확인해야 합니다.</p>
        </div>
      </Panel>
    </div>
  </>;
}
