"use client";
import { useState } from "react";
import { parseBudget, parseShare, shareText, type SimulatorChannel } from "@/lib/simulator";
import { amountToUnits } from "@/lib/allocation-balance";
import { decimalCents } from "@/lib/export-csv";

type Props = { channel: SimulatorChannel; share: string; amount: bigint | null; total: bigint | null; currency: string; locked: boolean; warning: string | null; onCommit: (share: string) => boolean; onLock: () => void };
export function ChannelAllocationRow({ channel, share, amount, total, currency, locked, warning, onCommit, onLock }: Props) {
  const [editing, setEditing] = useState<"share" | "amount" | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const shareValue = parseShare(share).units;
  const commit = (kind: "share" | "amount") => {
    let next = draft;
    if (kind === "amount") {
      const cents = /^(?:0+(?:\.0{0,2})?|\.0{1,2})$/.test(draft) ? BigInt(0) : parseBudget(draft).cents;
      const units = cents !== null && total !== null ? amountToUnits(cents, total) : null;
      if (units === null) { setError("0 이상, 총예산 이하의 금액을 소수 둘째 자리까지 입력하세요."); return; }
      next = shareText(units);
    }
    if (onCommit(next)) { setEditing(null); setError(""); }
    else { setEditing(null); setError("변경이 적용되지 않았습니다. 상단 안내를 확인하세요."); }
  };
  const begin = (kind: "share" | "amount") => { setEditing(kind); setDraft(kind === "share" ? share : amount === null ? "" : decimalCents(amount)); setError(""); };
  return <div className={"channel-row" + (locked ? " is-locked" : "")}>
    <div className="channel-identity"><span className={"channel-symbol channel-" + channel.id.toLowerCase()}>{channel.id.slice(0, 2)}</span><div><strong>{channel.label ?? channel.id}</strong><small>{channel.id} <span>· {shareText(channel.minUnits)}–{shareText(channel.maxUnits)}%</span></small></div></div>
    <div className="channel-controls">
      <input type="range" min="0" max="10000" step="1" value={shareValue ?? 0} disabled={locked || shareValue === null} aria-label={channel.id + " 비중 슬라이더"} aria-valuetext={shareValue === null ? "입력 확인 필요" : shareText(shareValue) + "%"} onChange={e => { onCommit(shareText(Number(e.target.value))); setEditing(null); setError(""); }} />
      <div className="channel-slider-labels"><span>0%</span><span>100%</span></div>
    </div>
    <div className="channel-number"><label className="sr-only" htmlFor={"share-" + channel.id}>{channel.id} 비중 (%)</label><div className="input-suffix"><input id={"share-" + channel.id} type="text" inputMode="decimal" maxLength={32} disabled={locked} value={editing === "share" ? draft : share} onFocus={() => begin("share")} onChange={e => setDraft(e.target.value)} onBlur={() => { if (editing === "share") commit("share"); }} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setEditing(null); setError(""); } }} aria-invalid={!!error || shareValue === null} aria-describedby={"channel-note-" + channel.id} /><span>%</span></div></div>
    <div className="channel-money"><label className="sr-only" htmlFor={"amount-" + channel.id}>{channel.id} 예산 ({currency})</label><div className="input-suffix"><input id={"amount-" + channel.id} type="text" inputMode="decimal" maxLength={32} disabled={locked || total === null} value={editing === "amount" ? draft : amount === null ? "" : decimalCents(amount)} placeholder="계산 보류" onFocus={() => begin("amount")} onChange={e => setDraft(e.target.value)} onBlur={() => { if (editing === "amount") commit("amount"); }} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setEditing(null); setError(""); } }} aria-invalid={!!error} aria-describedby={"channel-note-" + channel.id} /><span>{currency}</span></div></div>
    <button type="button" className="lock-button" aria-label={channel.id + " 비중 잠금"} aria-pressed={locked} onClick={() => { setEditing(null); setError(""); onLock(); }} title="비중을 고정합니다. 총예산이 바뀌면 금액은 변합니다."><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2" /><path d={locked ? "M8 10V6a4 4 0 0 1 8 0v4" : "M8 10V6a4 4 0 0 1 8 0"} /><path d="M12 14v3" /></svg></button>
    <p id={"channel-note-" + channel.id} className={"channel-note" + (error || warning ? " has-warning" : "")}>{error || warning || (locked ? "비중 고정됨" : `운영 범위 ${shareText(channel.minUnits)}–${shareText(channel.maxUnits)}%`)}</p>
  </div>;
}
