"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { comparisonColors } from "@/lib/chart-colors";
import { evaluateAllocation, initialInputs, parseShare, presetInputs, shareText, type SimulatorConfig } from "@/lib/simulator";
import { balanceAllocation } from "@/lib/allocation-balance";
import { accountPlanKey, compatiblePlan, decodePlans, STORAGE_KEY, type SavedPlan } from "@/lib/scenario-storage";
import { allocationCsv, decimalCents } from "@/lib/export-csv";
import { useWorkspaceSession } from "@/components/workspace-session";
import { ChannelAllocationRow } from "@/components/simulator/channel-allocation-row";

export function BudgetSimulator({ config, isDemo, sourceControls, importPanel }: { config: SimulatorConfig; isDemo: boolean; sourceControls?: ReactNode; importPanel?: ReactNode }) {
  const { login } = useWorkspaceSession();
  const planKey = accountPlanKey(login);
  const [hasLegacyPlans, setHasLegacyPlans] = useState(false);
  const [inputs, setInputs] = useState(() => initialInputs(config));
  const [locked, setLocked] = useState(() => config.channels.map(() => false));
  const [initiallyReady] = useState(() => {
    const initial = initialInputs(config);
    return evaluateAllocation(config, initial.budget, initial.shares).ready;
  });
  const [auto, setAuto] = useState(initiallyReady);
  const [name, setName] = useState("새 미디어 플랜");
  const [notice, setNotice] = useState("채널별 예산을 조정해 나만의 배분안을 만들어 보세요.");
  const [noticeError, setNoticeError] = useState(false);
  const [plans, setPlans] = useState<SavedPlan[]>([]);
  const [showPlans, setShowPlans] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [savedFingerprint, setSavedFingerprint] = useState("");
  const [revision, setRevision] = useState(0);
  const currency = config.currency ?? "USD";
  const result = evaluateAllocation(config, inputs.budget, inputs.shares);
  const fingerprint = JSON.stringify({ inputs, locked, auto, name });
  const money = (value: bigint | null) => value === null ? "—" : decimalCents(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const signed = (v: bigint) => (v > BigInt(0) ? "+" : "") + money(v);
  const inform = (message: string, error = false) => { setNotice(message); setNoticeError(error); };
  const units = () => {
    const parsed = inputs.shares.map(value => parseShare(value).units);
    return parsed.some(v => v === null) ? null : parsed as number[];
  };
  const commit = (index: number, share: string) => {
    if (locked[index]) { inform("잠긴 채널은 비중을 변경할 수 없습니다.", true); return false; }
    if (!auto) {
      setInputs(previous => ({ ...previous, shares: previous.shares.map((v, i) => i === index ? share : v) }));
      inform("입력 비중을 적용했습니다. 합계와 운영 범위를 확인하세요."); return true;
    }
    const current = units(), next = parseShare(share).units;
    if (!current || next === null) { inform("자동 배분 전에 유효한 비중을 입력하세요.", true); return false; }
    const balanced = balanceAllocation(current, result.bounds, locked, { index, units: next });
    if (!balanced.ok) { inform(balanced.error, true); return false; }
    setInputs(previous => ({ ...previous, shares: balanced.units.map(shareText) }));
    inform(config.channels[index].id + " 변경을 적용하고 잠기지 않은 채널의 비중을 조정했습니다."); return true;
  };
  const balance = (turnOn = false) => {
    const current = units();
    if (!current) { inform("잘못된 비중을 수정한 뒤 자동 배분을 실행하세요.", true); return; }
    const balanced = balanceAllocation(current, result.bounds, locked);
    if (!balanced.ok) { inform(balanced.error, true); return; }
    setInputs(previous => ({ ...previous, shares: balanced.units.map(shareText) }));
    if (turnOn) setAuto(true);
    setRevision(v => v + 1);
    inform("잠금과 운영 범위를 유지하며 비중 합계를 100%로 맞췄습니다.");
  };
  const preset = (kind: "s0" | "bounded") => {
    const next = presetInputs(config, kind);
    if (locked.some((v, i) => v && parseShare(next[i]).units !== parseShare(inputs.shares[i]).units)) { inform("미리 설정한 배분안이 잠긴 채널의 비중을 변경합니다. 해당 잠금을 해제한 뒤 적용하세요.", true); return; }
    setInputs(previous => ({ ...previous, shares: next }));
    setRevision(v => v + 1);
    if (kind === "bounded") { setAuto(false); inform("예시 추천안을 불러왔습니다. 원래 비중 합계는 99.9%입니다. ‘100%로 맞추기’를 실행하면 사용자 배분안으로 보정됩니다."); }
    else inform("동일 총예산에 기준 비중을 적용했습니다.");
  };
  const reset = () => { setInputs(initialInputs(config)); setLocked(config.channels.map(() => false)); setAuto(initiallyReady); setSelectedId(null); setSavedFingerprint(""); setName("새 미디어 플랜"); setRevision(v => v + 1); inform("초기 예산과 기존 비중으로 새 배분안을 시작합니다."); };
  const openPlans = () => {
    try { setPlans(decodePlans(localStorage.getItem(planKey)).filter(plan => compatiblePlan(plan, config))); setHasLegacyPlans(localStorage.getItem(STORAGE_KEY) !== null); setShowPlans(!showPlans); }
    catch { inform("저장소를 읽을 수 없습니다. 브라우저 저장 권한 또는 저장 데이터 형식을 확인하세요.", true); }
  };
  const importLegacyPlans = () => {
    try {
      const current = decodePlans(localStorage.getItem(planKey));
      const legacy = decodePlans(localStorage.getItem(STORAGE_KEY)).filter(plan => compatiblePlan(plan, config));
      const imported = legacy.filter(plan => !current.some(existing => existing.id === plan.id));
      if (!imported.length) { inform("현재 데이터에 맞는 새 배분안이 없습니다."); return; }
      if (current.length + imported.length > 100) { inform("저장 한도를 초과해 이전 배분안을 가져올 수 없습니다.", true); return; }
      const next = [...current, ...imported];
      localStorage.setItem(planKey, JSON.stringify(next));
      setPlans(next.filter(plan => compatiblePlan(plan, config)));
      inform(`로그인 전에 저장한 배분안 ${imported.length}개를 현재 계정으로 복사했습니다.`);
    } catch {
      inform("이전 배분안을 가져올 수 없습니다.", true);
    }
  };
  const save = (asCopy = false) => {
    if (!name.trim()) { inform("배분안 이름을 입력하세요.", true); return; }
    if (!result.amounts) { inform("잘못된 예산·비중을 수정한 뒤 저장하세요.", true); return; }
    try {
      const existing = decodePlans(localStorage.getItem(planKey));
      const plan: SavedPlan = { version: 1, id: !asCopy && selectedId ? selectedId : crypto.randomUUID(), name: asCopy ? name.trim().slice(0, 76) + " 복사본" : name.trim(), datasetId: config.datasetId ?? "", currency, weeks: config.weeks, channelIds: config.channels.map(c => c.id), budget: inputs.budget, shares: [...inputs.shares], locked: [...locked], autoBalance: auto && result.ready, savedAt: new Date().toISOString() };
      if (!existing.some(p => p.id === plan.id) && existing.length >= 100) { inform("이 브라우저에는 최대 100개 배분안을 저장할 수 있습니다.", true); return; }
      const next = [plan, ...existing.filter(p => p.id !== plan.id)];
      localStorage.setItem(planKey, JSON.stringify(next));
      setPlans(next); setSelectedId(plan.id); setName(plan.name);
      setSavedFingerprint(JSON.stringify({ inputs, locked, auto, name: plan.name }));
      inform(result.ready ? "배분안을 이 브라우저에 저장했습니다." : "제약 또는 합계 확인이 필요한 초안으로 저장했습니다.");
    } catch { inform("배분안을 저장하지 못했습니다. 저장 공간이나 브라우저 권한을 확인하세요. CSV로 별도 보관할 수 있습니다.", true); }
  };
  const restore = (plan: SavedPlan) => {
    if (!compatiblePlan(plan, config)) { inform("데이터셋·통화·기간·채널 구성이 달라 불러올 수 없습니다.", true); return; }
    const check = evaluateAllocation(config, plan.budget, plan.shares);
    if (!check.amounts || (plan.autoBalance && !check.ready)) { inform("저장된 배분안의 입력값 또는 자동 배분 설정이 유효하지 않습니다.", true); return; }
    const next = { budget: plan.budget, shares: [...plan.shares] };
    setInputs(next); setLocked([...plan.locked]); setAuto(plan.autoBalance); setName(plan.name); setSelectedId(plan.id); setRevision(v => v + 1);
    setSavedFingerprint(JSON.stringify({ inputs: next, locked: plan.locked, auto: plan.autoBalance, name: plan.name }));
    setShowPlans(false); inform("저장된 예산·비중·잠금·자동 배분 설정을 복원했습니다.");
  };
  const download = () => {
    try {
      const csv = allocationCsv(config, name, inputs.budget, inputs.shares, locked);
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = "budget-plan-" + new Date().toISOString().slice(0, 10) + ".csv";
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      inform("입력값·비교 금액·제약 상태를 CSV로 내보냈습니다.");
    } catch { inform("유효한 예산·비중을 입력한 뒤 다운로드하세요.", true); }
  };
  const changePct = (amount: bigint, baseline: bigint) => baseline === BigInt(0) ? "—" : (Number(amount - baseline) / Number(baseline) * 100).toFixed(1) + "%";
  const chart = config.channels.map((c, i) => ({ name: isDemo ? c.id : c.label ?? c.id, baseline: Number(c.s0), draft: result.shares[i].units === null ? null : result.units[i] / 100 }));
  const violations = result.constraints.filter(c => !c.valid).length;
  const delta = result.budgetDifference;
  return <div className="budget-workspace">
    <section className="simulator-heading"><div><h1>광고 예산 설계<span className="demo-badge">{isDemo ? "예시" : "엑셀"}</span></h1><p className="page-subtitle">총예산을 정하고 채널별 광고비를 조정하세요.</p></div><div className="heading-actions"><button type="button" className="btn" onClick={openPlans}>불러오기</button><button type="button" className="btn" onClick={download}>CSV 내보내기 <span aria-hidden="true">↗</span></button><button type="button" className="btn btn-primary" onClick={() => save()}>배분안 저장</button>{selectedId ? <button type="button" className="btn" onClick={() => save(true)}>복사본 저장</button> : null}</div></section>
    <div className="budget-source-toolbar">
      <div className="dataset-context">
        <span className="dataset-dot" aria-hidden="true" />
        <span className="dataset-name">{config.datasetName ?? "예시 데이터"}</span>
        <span>{currency} · {config.weeks}주</span>
      </div>
      <div className="budget-source-actions">{sourceControls}<Link className="text-button" href="/methodology/#simulator-guide">사용 가이드</Link></div>
    </div>
    {importPanel}
    <div className="plan-toolbar">
      <div className="plan-name">
        <label htmlFor="plan-name">배분안 이름</label>
        <input id="plan-name" value={name} maxLength={80} onChange={e => setName(e.target.value)} />
        <span className="save-state">{savedFingerprint && fingerprint === savedFingerprint ? "저장됨" : "저장 전"}</span>
      </div>
      {savedFingerprint && fingerprint === savedFingerprint ? <Link className="text-button" href={`/scenarios/?project=${config.datasetId}`}>저장한 예산안 비교하기 →</Link> : null}
    </div>
    {showPlans ? <section className="saved-plans" aria-label="저장된 배분안"><div className="section-title"><h2>저장된 배분안</h2><button type="button" className="text-button" onClick={() => setShowPlans(false)}>닫기</button></div><p>현재 계정의 배분안은 이 브라우저에 저장됩니다. 다른 기기에서 사용하려면 CSV로 별도 보관하세요.</p>{hasLegacyPlans ? <button type="button" className="btn" onClick={importLegacyPlans}>로그인 전에 저장한 배분안 복사</button> : null}{plans.length ? <ul>{plans.map(plan => <li key={plan.id}><div><strong>{plan.name}</strong><small>{plan.currency} · {plan.weeks}주 · {new Date(plan.savedAt).toLocaleString("ko-KR")}</small></div><button type="button" className="btn" onClick={() => restore(plan)} aria-label={plan.name + " 불러오기"}>불러오기</button></li>)}</ul> : <p>아직 저장한 배분안이 없습니다.</p>}</section> : null}
    <section className="kpi-strip" aria-label="예산 요약"><div><span>총 광고예산 <small>{currency}</small></span><strong>{money(result.budget.cents)}</strong><small>{config.weeks}주 계획 예산</small></div><div><span>배분 금액 <small>{currency}</small></span><strong>{money(result.allocated)}</strong><small>비중 합계 {result.sumUnits === null ? "입력 확인" : shareText(result.sumUnits) + "%"}</small></div><div className={delta !== null && delta !== BigInt(0) ? "kpi-warning" : ""}><span>{delta !== null && delta > BigInt(0) ? "초과 배분" : "미배분 금액"} <small>{currency}</small></span><strong>{money(delta === null ? null : delta < BigInt(0) ? -delta : delta)}</strong><small>{delta === BigInt(0) ? "전체 예산 배분 완료" : "비중 합계와 예산을 확인하세요"}</small></div><div><span>운영 범위</span><strong className={"status-value " + (result.ready ? "status-good" : "status-warning")}>{result.ready ? "검사 통과" : "확인 필요"}</strong><small>{violations ? violations + "개 채널 범위 확인" : "채널별 최소·최대 비중 검사"}</small></div></section>
    <div className="simulator-grid">
      <section className="editor-panel" aria-labelledby="allocation-title"><div className="section-title"><div><h2 id="allocation-title">채널 예산 설정</h2><p>슬라이더 또는 직접 입력으로 배분을 조정하세요.</p></div><button type="button" className="text-button" onClick={reset}>초기화</button></div>
        <div className="budget-setting"><label htmlFor="simulator-budget">총 광고예산</label><div className="input-suffix"><span className="currency-prefix">{currency}</span><input id="simulator-budget" type="text" inputMode="decimal" value={inputs.budget} maxLength={32} onChange={e => setInputs(previous => ({ ...previous, budget: e.target.value }))} aria-invalid={!!result.budget.error} aria-describedby="budget-error" /></div><span className="period-tag">{config.weeks}주</span></div>
        {result.budget.error ? <p id="budget-error" className="field-error">{result.budget.error}</p> : <p id="budget-error" className="budget-hint">총예산을 바꾸면 비중은 유지되고 채널별 금액이 변경됩니다.</p>}
        <div className="allocation-tools"><label className="switch-label"><input type="checkbox" role="switch" checked={auto} onChange={e => e.target.checked ? balance(true) : (setAuto(false), inform("자동 배분을 껐습니다. 각 채널 비중을 독립적으로 편집할 수 있습니다."))} /><span className="switch-track" aria-hidden="true" />자동 배분</label><button type="button" className="text-button" onClick={() => balance()}>100%로 맞추기</button><span className="lock-hint">잠금은 비중을 고정합니다</span></div>
        <div className="channel-column-head" aria-hidden="true"><span>광고 채널</span><span>배분 조정</span><span>비중</span><span>채널 예산</span><span>잠금</span></div>
        <div className="channel-list">{result.bounds.map((channel, i) => <ChannelAllocationRow key={channel.id + "-" + revision} channel={channel} share={inputs.shares[i]} amount={result.amounts?.[i] ?? null} total={result.budget.cents} currency={currency} locked={locked[i]} warning={result.constraints[i].valid ? null : result.constraints[i].message} onCommit={share => commit(i, share)} onLock={() => { setLocked(previous => previous.map((v, index) => i === index ? !v : v)); inform(channel.id + (locked[i] ? " 비중 잠금을 해제했습니다." : " 비중을 고정했습니다. 총예산 변경 시 금액은 변합니다.")); }} />)}</div>
        <div className="allocation-total"><span>합계</span><strong className={result.sumUnits === 10000 ? "" : "status-warning"}>{result.sumUnits === null ? "입력 확인" : shareText(result.sumUnits) + "%"}</strong><strong>{money(result.allocated)} <small>{currency}</small></strong></div>
        <div className="preset-bar"><span>배분 시작점</span><button type="button" className="btn btn-small" onClick={() => preset("s0")}>기존안</button>{isDemo ? <button type="button" className="btn btn-small btn-demo" onClick={() => preset("bounded")}>예시 추천안 적용</button> : null}</div>
      </section>
      <section className="comparison-panel" aria-labelledby="comparison-title"><div className="section-title"><div><h2 id="comparison-title">배분 비교</h2><p>동일 총예산 기준 · 채널별 비중</p></div><span className="chart-unit">%</span></div><div className="chart-legend"><span><i className="legend-base" />기존안</span><span><i className="legend-draft" />사용자 배분안</span></div>
        {result.sumUnits === null ? <div className="chart-empty">유효한 비중을 입력하면 비교 차트가 표시됩니다.</div> : <div className="allocation-chart" role="img" aria-label="기존안과 사용자 배분안 채널별 비중 비교. 아래 상세 표에 동일 수치 제공."><ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 420, height: 250 }}><BarChart data={chart} layout="vertical" margin={{ top: 4, right: 18, bottom: 0, left: 0 }} barGap={3}><CartesianGrid horizontal={false} stroke="#e8edf4" /><XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} unit="%" /><YAxis type="category" dataKey="name" width={55} tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} /><Tooltip formatter={value => Number(value).toFixed(2) + "%"} /><Bar dataKey="baseline" name="기존안" fill={comparisonColors.baseline} radius={[0, 3, 3, 0]} barSize={9} isAnimationActive={false} /><Bar dataKey="draft" name="사용자 배분안" fill={comparisonColors.alternative} radius={[0, 3, 3, 0]} barSize={9} isAnimationActive={false} /></BarChart></ResponsiveContainer></div>}
        <div className="change-summary"><h3>기존안 대비 변경</h3>{config.channels.map((channel, i) => { const amount = result.amounts?.[i], baseline = result.baseline?.[i]; const difference = amount !== undefined && baseline !== undefined ? amount - baseline : null; return <div key={channel.id}><span className="wrap-anywhere">{isDemo ? channel.id : channel.label ?? channel.id}</span><strong>{difference === null ? "—" : signed(difference)}<small>{currency}</small></strong><span className={difference !== null && difference !== BigInt(0) ? "change-active" : ""}>{amount !== undefined && baseline !== undefined ? changePct(amount, baseline) : "—"}</span></div>; })}</div>
        <div className="model-note"><span className="info-circle">i</span><p>배분액과 운영 범위를 비교하는 도구입니다. 사용자 배분안의 매출·ROAS는 아직 예측하지 않습니다. <Link href="/methodology/">모델 정보 ↗</Link></p></div>
      </section>
    </div>
    <div className={"workspace-notice" + (noticeError ? " notice-error" : "")} role="status" aria-live="polite"><span aria-hidden="true">{noticeError ? "!" : "✓"}</span><p>{notice}</p></div>
    <details className="allocation-details"><summary>채널별 상세 비교 <span>금액 · 비중 · 운영 범위</span></summary><div className="detail-table-scroll" role="region" aria-label="채널별 상세 비교 표" tabIndex={0}><table><caption className="sr-only">기존안과 사용자 배분안 상세 비교 · {currency}</caption><thead><tr>{["채널", "기존 비중", "사용자 비중", "변화 (%p)", "기존 금액", "사용자 금액", "증감액", "증감률", "운영 범위"].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{config.channels.map((c, i) => { const amount = result.amounts?.[i], base = result.baseline?.[i]; return <tr key={c.id}><th scope="row">{c.label ?? c.id}</th><td>{c.s0}%</td><td>{result.shares[i].units === null ? "입력 오류" : shareText(result.units[i]) + "%"}</td><td>{result.shares[i].units === null ? "—" : (result.units[i] / 100 - Number(c.s0)).toFixed(2)}</td><td>{money(base ?? null)}</td><td>{money(amount ?? null)}</td><td>{amount !== undefined && base !== undefined ? signed(amount - base) : "—"}</td><td>{amount !== undefined && base !== undefined ? changePct(amount, base) : "—"}</td><td>{result.constraints[i].valid ? "충족" : result.constraints[i].message}</td></tr>; })}</tbody></table></div><p>금액 입력은 가장 가까운 0.01% 비중으로 변환합니다. 표시 금액은 센트 잔여분이 큰 채널부터 배정하며, 합계 100%에서는 총예산과 센트까지 일치합니다. 기존 금액이 0이면 증감률을 계산하지 않습니다.</p></details>
    <footer className="simulator-footer"><span>{isDemo ? "예시 데이터" : "엑셀 기준"} · 예산 설계용</span>{isDemo ? <Link href="/eda/">예시 데이터 상세</Link> : null}<Link href="/methodology/">사용 가이드 및 데이터 출처 ↗</Link></footer>
  </div>;
}
