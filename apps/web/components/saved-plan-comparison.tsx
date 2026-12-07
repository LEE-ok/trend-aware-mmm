"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useState, useSyncExternalStore } from "react";
import { DataTable, Metric, Panel } from "@/components/analysis-ui";
import { useBudgetProjects } from "@/components/simulator/use-budget-projects";
import { PrintReportButton } from "@/components/print-report-button";
import { downloadCsv } from "@/lib/download-csv";
import { useWorkspaceSession } from "@/components/workspace-session";
import { accountPlanKey, compatiblePlan, decodePlans } from "@/lib/scenario-storage";
import { evaluateAllocation, shareText, signedShareText, signedUsd, usd, type SimulatorConfig } from "@/lib/simulator";

const unavailable = Symbol("storage unavailable");

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readStorage(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return unavailable;
  }
}

type ComparisonProps = {
  config: SimulatorConfig; report?: boolean; initialBase?: string; initialTarget?: string; initialProject?: string;
};

export function SavedPlanComparison(props: ComparisonProps) {
  return <Suspense fallback={<p role="status">배분안을 불러오는 중입니다.</p>}>
    <LinkedPlanComparison {...props} />
  </Suspense>;
}

function LinkedPlanComparison(props: ComparisonProps) {
  const requestedProject = useSearchParams().get("project") ?? undefined;
  const initialProject = props.initialProject ?? requestedProject;
  return <PlanComparison key={initialProject} {...props} initialProject={initialProject} />;
}

function PlanComparison({ config: demo, report = false, initialBase = "", initialTarget = "", initialProject }: ComparisonProps) {
  const projects = useBudgetProjects(demo);
  const [projectId, setProjectId] = useState(initialProject);
  const config = [demo, ...projects.configs].find(item => item.datasetId === projectId) ?? projects.active;
  const currency = config.currency ?? "USD";
  const formatMoney = (cents: bigint) => usd(cents, currency);
  const formatChange = (cents: bigint) => signedUsd(cents, currency);
  const { login } = useWorkspaceSession();
  const key = accountPlanKey(login);
  const getSnapshot = useCallback(() => readStorage(key), [key]);
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => undefined);
  const [baseId, setBaseId] = useState(initialBase);
  const [targetId, setTargetId] = useState(initialTarget);
  const title = report ? "내 예산안 보고서" : "내 예산안 비교";
  const projectPicker = <label className="mb-4 grid max-w-lg gap-1 text-sm font-medium print:hidden">
    예산 프로젝트
    <select className="w-full rounded-md border border-slate-300 bg-white p-2" value={config.datasetId} onChange={event => {
      setProjectId(event.target.value);
      setBaseId("");
      setTargetId("");
    }}>
      {[demo, ...projects.configs].map(item => <option key={item.datasetId} value={item.datasetId}>{item.datasetName}</option>)}
    </select>
  </label>;

  if (raw === undefined) return <Panel title={title}><p role="status">배분안을 불러오는 중입니다.</p></Panel>;

  let plans;
  try {
    if (raw === unavailable) throw new Error();
    plans = decodePlans(raw).filter(plan => compatiblePlan(plan, config));
  } catch {
    return <Panel title={title}><p role="alert">이 브라우저의 저장된 배분안을 읽을 수 없습니다.</p></Panel>;
  }

  if (plans.length < 2) {
    return <Panel title={title}>
      {projectPicker}
      <div className="rounded-xl bg-slate-50 p-5">
        <p className="font-semibold text-slate-900">{plans.length === 0 ? "비교할 예산안을 먼저 만들어 주세요" : "비교할 예산안을 한 개 더 저장해 주세요"}</p>
        <p className="mt-2 text-sm leading-6 text-slate-600">광고 예산 설계에서 채널 예산을 조정하고 ‘배분안 저장’을 누르세요. 같은 예산 프로젝트에 두 안을 저장하면 비교할 수 있습니다. 수정한 안은 ‘복사본 저장’으로 따로 보관하세요.</p>
        <Link href={`/simulator/?project=${config.datasetId}`} className="btn btn-primary mt-4">예산안 만들기</Link>
      </div>
    </Panel>;
  }

  const base = plans.find(plan => plan.id === baseId) ?? plans[1];
  const target = plans.find(plan => plan.id === targetId && plan.id !== base.id)
    ?? plans.find(plan => plan.id !== base.id)!;
  const before = evaluateAllocation(config, base.budget, base.shares);
  const after = evaluateAllocation(config, target.budget, target.shares);
  const compare = (a: bigint, b: bigint) => [formatMoney(a), formatMoney(b), formatChange(b - a)];
  const rows = before.budget.cents !== null && after.budget.cents !== null
    && before.allocated !== null && after.allocated !== null && before.amounts && after.amounts
    ? [
        ["총 광고예산", ...compare(before.budget.cents, after.budget.cents), "—", "—", "—"],
        ["배분 합계", ...compare(before.allocated, after.allocated), shareText(before.sumUnits!) + "%", shareText(after.sumUnits!) + "%", signedShareText(after.sumUnits! - before.sumUnits!) + " %p"],
        ...config.channels.map((channel, i) => [
          channel.label ?? channel.id,
          ...compare(before.amounts![i], after.amounts![i]),
          shareText(before.units[i]) + "%",
          shareText(after.units[i]) + "%",
          signedShareText(after.units[i] - before.units[i]) + " %p",
        ]),
      ]
    : null;

  const maxChannelSpend = Math.max(1, ...(before.amounts ?? []).map(Number), ...(after.amounts ?? []).map(Number));

  return <Panel title={title} note={`${config.datasetName} · ${config.currency} · ${config.weeks}주 · 저장한 예산과 채널 비중 비교`}>
    {projectPicker}
    <p className="mb-3 break-words text-sm font-semibold text-slate-800">{base.name} → {target.name}</p>
    <div className="mb-4 grid gap-3 sm:grid-cols-2 print:hidden">
      <label className="grid min-w-0 gap-1 text-sm font-medium">
        기준 배분안
        <select className="w-full rounded-md border border-slate-300 bg-white p-2" value={base.id} onChange={event => setBaseId(event.target.value)}>
          {plans.map((plan, index) => <option key={plan.id} value={plan.id}>{plan.name} · {index + 1}번</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-medium">
        비교 배분안
        <select className="w-full rounded-md border border-slate-300 bg-white p-2" value={target.id} onChange={event => setTargetId(event.target.value)}>
          {plans.map((plan, index) => plan.id !== base.id
            ? <option key={plan.id} value={plan.id}>{plan.name} · {index + 1}번</option>
            : null)}
        </select>
      </label>
    </div>
    {rows ? <>
      <div className="my-5 grid gap-3 sm:grid-cols-3">
        <Metric tone={before.ready ? "baseline" : "warning"} label="기준안 총예산" value={formatMoney(before.budget.cents!)} note={before.ready ? "배분 조건 충족" : "초안 · 배분 합계 또는 조건 확인 필요"} />
        <Metric tone={after.ready ? "alternative" : "warning"} label="비교안 총예산" value={formatMoney(after.budget.cents!)} note={after.ready ? "배분 조건 충족" : "초안 · 배분 합계 또는 조건 확인 필요"} />
        <Metric label="총예산 변화" value={formatChange(after.budget.cents! - before.budget.cents!)} note="비교안 총예산에서 기준안 총예산을 뺀 값" />
      </div>
      <h3 className="mb-3 font-semibold text-slate-900">채널별 광고비 변화</h3>
      <div aria-hidden="true" className="mb-3 flex flex-wrap gap-4 text-xs text-slate-600">
        <span><i className="mr-1.5 inline-block size-2.5 rounded-sm comparison-mark-base" />기준안</span>
        <span><i className="mr-1.5 inline-block size-2.5 rounded-sm comparison-mark-alt" />비교안</span>
      </div>
      <div className="mb-5 divide-y divide-slate-100" aria-hidden="true">
        {config.channels.map((channel, i) => {
          const baseline = before.amounts![i];
          const compared = after.amounts![i];
          return <div key={channel.id} className="grid gap-2 py-3 sm:grid-cols-[10rem_1fr_10rem] sm:items-center">
            <span className="text-sm font-medium text-slate-800">{channel.label ?? channel.id}</span>
            <div className="space-y-1.5">
              <div className="h-2 rounded-full comparison-mark-base" style={{ width: `${Number(baseline) / maxChannelSpend * 100}%` }} />
              <div className="h-2 rounded-full comparison-mark-alt" style={{ width: `${Number(compared) / maxChannelSpend * 100}%` }} />
            </div>
            <span className="text-sm font-semibold tabular-nums text-slate-800 sm:text-right">{formatChange(compared - baseline)}</span>
          </div>;
        })}
      </div>
      <DataTable caption="채널별 상세 금액과 비중 · 변화량은 비교안에서 기준안을 뺀 값" numeric={[1, 2, 3, 4, 5, 6]} headings={["항목", "기준 금액", "비교 금액", "금액 변화", "기준 비중", "비교 비중", "비중 변화 (%p)"]} rows={rows} />
      <div className="mt-4 flex flex-wrap gap-2 print:hidden">
        <button type="button" className="btn" onClick={() => downloadCsv("budget-comparison.csv", [
          ["예산 프로젝트", config.datasetName ?? "", "통화", currency, "계획 기간 (주)", config.weeks],
          ["기준안", base.name, "비교안", target.name],
          ["항목", "기준 금액", "비교 금액", "금액 변화", "기준 비중", "비교 비중", "비중 변화 (%p)"],
          ...rows,
        ])}>비교표 CSV 내보내기</button>
        {report ? <PrintReportButton section="personal-budget" /> : <Link className="btn btn-primary" href={`/reports/?project=${config.datasetId}&base=${encodeURIComponent(base.id)}&target=${encodeURIComponent(target.id)}#my-budget-report`}>이 비교로 보고서 보기</Link>}
      </div>
    </> : <p role="alert">선택한 배분안의 예산 또는 비중이 유효하지 않습니다.</p>}
  </Panel>;
}
