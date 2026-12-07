"use client";

import { useState } from "react";
import { comparisonColors } from "@/lib/chart-colors";
import { DataTable, Metric, Panel } from "@/components/analysis-ui";
import { Extrapolation, ModelSelect } from "@/components/mmm-shared";
import { modelLabel, fixed, interval, results, signed, type Scenario } from "@/lib/mmm-results";

function IntervalChart({ rows }: { rows: Scenario[] }) {
  const min = 0;
  const max = 22;
  const x = (value: number) => 105 + (value - min) / (max - min) * 565;
  return <div className="max-w-full overflow-x-auto" role="region" aria-label="시나리오 구간 차트 · 작은 화면에서 가로 스크롤" tabIndex={0}><svg viewBox="0 0 720 540" className="w-full min-w-[640px]" role="img" aria-label="시나리오별 평균 매출과 모델 추정 범위(80%). 단위 억 USD. 아래 대체 표 제공.">
    <title>시나리오별 예상 매출 평균(점)과 모델 추정 범위(80%)(선), 억 USD. 아래 대체 표 제공.</title>
    {[0, 5, 10, 15, 20].map(tick => <g key={tick}><line x1={x(tick)} x2={x(tick)} y1="20" y2="495" stroke="#e2e8f0" /><text x={x(tick)} y="518" textAnchor="middle" fontSize="13" fill="#475569">{tick}</text></g>)}
    {rows.map((row, index) => { const y = 38 + index * 36; const color = row.extrapolation ? comparisonColors.warning : row.id === "S0" ? comparisonColors.baseline : comparisonColors.alternative; return <g key={row.id}>
      <text x="10" y={y + 4} fontSize="13" fill={color}>{row.id}{row.extrapolation ? " ⚠" : ""}</text>
      <line x1={x(row.interval[0])} x2={x(row.interval[1])} y1={y} y2={y} stroke={color} strokeWidth="3" />
      {row.interval.map((v, i) => <line key={i} x1={x(v)} x2={x(v)} y1={y - 6} y2={y + 6} stroke={color} strokeWidth="2" />)}
      <circle cx={x(row.mean)} cy={y} r="5" fill={color}><title>{`${row.id}: ${fixed(row.mean)} 억 USD, 80% ${interval(row.interval)}`}</title></circle>
    </g>; })}
    <text x="390" y="538" textAnchor="middle" fontSize="13" fill="#475569">13주 매출 합계 (억 USD)</text>
  </svg></div>;
}

const channelLabels: Readonly<Record<string, string>> = {
  DM: "우편 광고",
  SO: "소셜 광고",
  VIDTR: "TV · 전통 영상",
  VIDDIG: "디지털 영상",
  SEM: "검색 광고",
};

function describeScenario(row: Scenario) {
  if (!row.from_channel || !row.to_channel) return "기존 배분 유지";
  return `${channelLabels[row.from_channel]} → ${channelLabels[row.to_channel]} · ${row.shift_pp} %p`;
}

export function ScenarioResults() {
  const [id, setId] = useState(results.default_scenario_model);
  const [scenarioId, setScenarioId] = useState("S1_10");
  const model = results.scenario_models.find(model => model.id === id)!;
  const baseline = model.scenarios.find(row => row.id === "S0")!;
  const scenario = model.scenarios.find(row => row.id === scenarioId) ?? baseline;
  const overlapsBaseline = scenario.interval[0] <= baseline.interval[1] && baseline.interval[0] <= scenario.interval[1];
  return <div className="space-y-5">
    <Panel title="예산을 옮기면 예상 매출은 어떻게 달라질까요?">
      <label htmlFor="demo-budget-move" className="block text-sm font-medium text-slate-800">비교할 예산 이동</label>
      <select id="demo-budget-move" value={scenario.id} onChange={event => setScenarioId(event.target.value)}
        className="mb-4 mt-2 w-full max-w-lg rounded-lg border border-slate-300 bg-white p-3 text-sm">
        {model.scenarios.map(row => <option key={row.id} value={row.id}>{describeScenario(row)}</option>)}
      </select>
      <div aria-live="polite">
        {scenario.shift_pp > 0 ? <p className="mb-4 text-sm text-slate-700">
          옮기는 광고비 <strong>{fixed(results.budget_million_usd * scenario.shift_pp / 100, 2)} 백만 USD</strong> · 총 광고예산은 그대로 유지
        </p> : null}
        <div className="grid gap-3 sm:grid-cols-3">
          <Metric tone="baseline" label="기존 배분 예상 매출" value={`${fixed(baseline.mean)} 억 USD`} note={`모델 추정 범위(80%) ${interval(baseline.interval)} 억 USD`} />
          <Metric tone={scenario.extrapolation ? "warning" : "alternative"} label="선택한 배분 예상 매출" value={`${fixed(scenario.mean)} 억 USD`} note={`모델 추정 범위(80%) ${interval(scenario.interval)} 억 USD`} />
          <Metric label="기존 배분 대비 매출 변화" value={scenario.change_pct === null ? "0.0%" : `${signed(scenario.change_pct)}%`} note="예시 모델의 평균 매출 추정치 기준" />
        </div>
        {scenario.id !== "S0" && overlapsBaseline ? <p className="mt-4 text-sm leading-6 text-slate-600">
          두 매출 추정 범위이 겹칩니다. 평균 추정치에 차이가 있어도 실제 개선 여부는 불확실합니다.
        </p> : null}
        {scenario.extrapolation ? <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          디지털 영상 광고비가 과거 집행 범위를 넘는 사례입니다. 이 구간에서는 모델 추정의 불확실성이 더 큽니다.
        </p> : null}
      </div>
    </Panel>
    <details className="rounded-xl border border-slate-200 bg-white p-4">
      <summary className="cursor-pointer font-semibold text-slate-900">모든 예시 사례와 예측 구간 보기</summary>
      <div className="mt-5 space-y-5">
        <ModelSelect id="scenario-model" label="비교에 사용할 모델" value={id} onChange={setId} options={results.scenario_models} />
        <IntervalChart rows={model.scenarios} />
        <DataTable caption={`${modelLabel(model.label)} · 13주 예상 매출 · 점은 평균, 선은 모델 추정 범위(80%)`}
          headings={["코드", "예산 이동", "평균 매출", "모델 추정 범위(80%)", "기존 배분 대비", "과거 집행 범위"]}
          rows={model.scenarios.map(row => [
            row.id, describeScenario(row), `${fixed(row.mean)} 억 USD`, `${interval(row.interval)} 억 USD`,
            row.change_pct === null ? "기준" : `${signed(row.change_pct)}%`,
            <Extrapolation key={row.id} active={row.extrapolation} />,
          ])} />
      </div>
    </details>
  </div>;
}
