"use client";

import { useRef, useState, type FormEvent } from "react";
import type { Sheet } from "read-excel-file/browser";
import { DataTable } from "@/components/analysis-ui";
import { decimalCents } from "@/lib/export-csv";
import { evaluateAllocation, shareText, type SimulatorConfig } from "@/lib/simulator";
import { detectHeader, detectMapping, fields, importWorkbookBudget, type Field, type Mapping } from "@/lib/workbook-budget";

const inputClass = "w-full min-w-0 rounded-md border border-slate-300 bg-white p-2 text-sm";

function ColumnMapping({ sheet, fileName, onApply }: {
  sheet: Sheet; fileName: string; onApply: (config: SimulatorConfig) => void;
}) {
  const [header, setHeader] = useState(() => detectHeader(sheet.data).index);
  const [mapping, setMapping] = useState<Mapping>(() => detectMapping(sheet.data[header] ?? []));
  const [scale, setScale] = useState<string>();
  const percentColumns = [mapping.share, mapping.minShare, mapping.maxShare];
  const suggestedScale = sheet.data.slice(header + 1).some(row => percentColumns.some(index => {
    const cell = row[index ?? -1];
    return (typeof cell === "number" || typeof cell === "string") && Number(cell) > 1;
  })) ? "points" : "ratio";
  const [preview, setPreview] = useState<SimulatorConfig | null>(null);
  const [error, setError] = useState("");

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      setPreview(importWorkbookBudget(sheet.data, header, mapping, {
        budget: String(data.get("budget")),
        currency: String(data.get("currency")).trim().toUpperCase(),
        weeks: String(data.get("weeks")),
        ratio: data.get("scale") === "ratio",
        name: `${fileName} · ${sheet.sheet}`,
      }));
      setError("");
    } catch (failure) {
      setPreview(null);
      setError((failure as Error).message);
    }
  }

  async function apply() {
    if (!preview) return;
    try {
      const rules = JSON.stringify({ ...preview, datasetName: undefined });
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rules));
      const datasetId = "excel-" + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      onApply({ ...preview, datasetId });
    } catch {
      setError("시뮬레이터에 적용하지 못했습니다. HTTPS 또는 로컬 주소에서 다시 시도하세요.");
    }
  }

  const validation = preview && evaluateAllocation(preview, preview.budget, preview.channels.map(channel => channel.s0));
  return <>
    <form className="mt-4 space-y-4" onSubmit={review} onChange={() => { setPreview(null); setError(""); }}>
      <label className="block max-w-xs text-sm font-medium">제목 행
        <input className={inputClass} type="number" min={1} max={sheet.data.length || 1} value={header + 1}
          onChange={event => {
            const row = Math.max(0, Number(event.target.value) - 1);
            setHeader(row);
            setMapping(detectMapping(sheet.data[row] ?? []));
          }} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(Object.keys(fields) as Field[]).map(field => <label className="grid min-w-0 gap-1 text-sm font-medium" key={field}>
          {fields[field][0]}
          <select className={inputClass} value={mapping[field] ?? ""} onChange={event => {
            const column = event.target.value;
            setMapping(current => ({ ...current, [field]: column === "" ? undefined : Number(column) }));
          }}>
            <option value="">선택 안 함</option>
            {(sheet.data[header] ?? []).map((cell, index) => <option key={index} value={index}>{index + 1}열 · {String(cell ?? "빈 제목")}</option>)}
          </select>
        </label>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-1 text-sm font-medium">총예산<input className={inputClass} name="budget" inputMode="decimal" placeholder="비우면 기존예산 합계" /></label>
        <label className="grid gap-1 text-sm font-medium">통화 코드<input className={inputClass} name="currency" defaultValue="KRW" maxLength={3} required /></label>
        <label className="grid gap-1 text-sm font-medium">계획 기간 (주)<input className={inputClass} name="weeks" type="number" min={1} max={520} defaultValue={13} required /></label>
        <label className="grid gap-1 text-sm font-medium">비중 입력 방식
          <select className={inputClass} name="scale" value={scale ?? suggestedScale} onChange={event => setScale(event.target.value)}>
            <option value="ratio">엑셀 백분율 · 0.6은 60%</option>
            <option value="points">일반 숫자 · 60은 60%</option>
          </select>
        </label>
      </div>
      <button className="btn" type="submit">예산 기준 미리보기</button>
    </form>

    {error ? <p className="mt-3 text-sm text-red-700" role="alert">{error}</p> : null}
    {preview && validation ? <div className="mt-4 space-y-3">
      <DataTable caption={`${preview.channels.length}개 채널 · 총예산 ${preview.budget} ${preview.currency} · ${preview.weeks}주`}
        headings={["채널", "기준 비중", "최소 비중", "최대 비중", "최소 금액", "최대 금액", "기준안 검사"]}
        rows={preview.channels.map((channel, i) => [
          channel.label, `${channel.s0}%`, `${shareText(channel.minUnits)}%`, `${shareText(channel.maxUnits)}%`,
          channel.minAmountCents === undefined ? "—" : decimalCents(BigInt(channel.minAmountCents)),
          channel.maxAmountCents === undefined ? "—" : decimalCents(BigInt(channel.maxAmountCents)),
          validation.constraints[i].valid ? "충족" : validation.constraints[i].message,
        ])} />
      <p className="text-sm text-slate-600">적용하면 현재 입력을 엑셀 기준으로 교체합니다. 기존 예산에서 비중을 계산할 때는 소수 둘째 자리까지 맞춥니다.</p>
      <button type="button" className="btn btn-primary" onClick={() => void apply()}>시뮬레이터에 적용</button>
    </div> : null}
  </>;
}

export function WorkbookImport({ onApply }: { onApply: (config: SimulatorConfig) => void }) {
  const [workbook, setWorkbook] = useState<{ fileName: string; sheets: Sheet[]; revision: number }>();
  const [sheetIndex, setSheetIndex] = useState(0);
  const [status, setStatus] = useState("");
  const sequence = useRef(0);

  async function load(file: File | undefined) {
    const revision = ++sequence.current;
    setWorkbook(undefined);
    setStatus("");
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
      setStatus("5 MB 이하의 .xlsx 파일을 선택하세요.");
      return;
    }
    setStatus("엑셀 시트와 제목 행을 읽고 있습니다.");
    try {
      const { default: readWorkbook } = await import("read-excel-file/browser");
      const sheets = await readWorkbook(file);
      if (revision !== sequence.current) return;
      if (!sheets.length) throw new Error();
      const matches = sheets.map(sheet => detectHeader(sheet.data).score);
      setSheetIndex(matches.indexOf(Math.max(...matches)));
      setWorkbook({ fileName: file.name, sheets, revision });
      setStatus("");
    } catch {
      if (revision === sequence.current) setStatus("엑셀 파일을 읽을 수 없습니다. 파일 형식과 암호 보호 여부를 확인하세요.");
    }
  }

  return <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="import-budget-title">
    <h2 className="text-lg font-semibold" id="import-budget-title">엑셀 예산 기준 가져오기</h2>
    <p className="mt-2 text-sm leading-6 text-slate-600">채널당 한 행으로 정리한 .xlsx 파일을 선택하세요. 채널명과 기존 예산 또는 기존 비중이 필요합니다. 파일은 이 브라우저에서 처리합니다.</p>
    <label className="mt-4 block text-sm font-medium">예산 기준 파일
      <input className="mt-2 block w-full text-sm" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={event => void load(event.target.files?.[0])} />
    </label>
    {status ? <p className="mt-3 text-sm" role="status">{status}</p> : null}
    {workbook ? <>
      <label className="mt-4 block max-w-xs text-sm font-medium">분석할 시트
        <select className={inputClass} value={sheetIndex} onChange={event => setSheetIndex(Number(event.target.value))}>
          {workbook.sheets.map((sheet, index) => <option key={sheet.sheet} value={index}>{sheet.sheet}</option>)}
        </select>
      </label>
      <ColumnMapping key={`${workbook.revision}-${sheetIndex}`} sheet={workbook.sheets[sheetIndex]} fileName={workbook.fileName} onApply={onApply} />
    </> : null}
  </section>;
}
