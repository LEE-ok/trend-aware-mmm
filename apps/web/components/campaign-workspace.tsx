"use client";

import { useEffect, useState, type FormEvent } from "react";
import { DataTable, Metric, Panel } from "@/components/analysis-ui";
import { PrintReportButton } from "@/components/print-report-button";
import { downloadCsv } from "@/lib/download-csv";

import { useWorkspaceSession } from "@/components/workspace-session";
import { ApiError, campaignRequest, type Report, type Workspace } from "@/lib/campaign-api";

const campaignFields = [
  ["date", "날짜"], ["channel", "채널"], ["spend", "광고비"],
  ["clicks", "클릭 수"], ["results", "결과 수"], ["attributed_revenue", "광고 기여 매출"], ["campaign", "캠페인 ID 또는 이름"],
] as const;
type CampaignField = (typeof campaignFields)[number][0];
type Preview = { fields: string[]; mapping: Partial<Record<CampaignField, string>>; sample: string[][]; headerRow: number };
type Upload = { file: File; csv: string; encoding: string; preview: Preview; mapping: Preview["mapping"] };

function decodeCampaignFile(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const bom = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le"
    : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : null;
  if (bom) return { csv: new TextDecoder(bom, { fatal: true }).decode(buffer), encoding: "UTF-16" };
  try {
    return { csv: new TextDecoder("utf-8", { fatal: true }).decode(buffer), encoding: "UTF-8" };
  } catch {
    return { csv: new TextDecoder("euc-kr", { fatal: true }).decode(buffer), encoding: "한글 CSV(CP949)" };
  }
}

const formatter = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 });

const template = [
  ["date", "channel", "spend", "clicks", "results", "attributed_revenue"],
  ["2026-11-01", "검색 광고", 100000, 250, 20, 450000],
];

function CampaignReport({ report, previous }: { report: Report; previous?: Report }) {
  const [channel, setChannel] = useState("");
  const [sort, setSort] = useState<"spend" | "cpc" | "cpr" | "roas">("spend");
  const channels = report.channels.filter(row => !channel || row.name === channel)
    .toSorted((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  const delta = (a: number | null, b: number | null, unit: string) => a === null || b === null ? "—"
    : `${a > b ? "+" : ""}${formatter.format(a - b)}${unit}`;
  const { total, currency, resultType } = report;
  const previousByChannel = new Map(previous?.channels.map(row => [row.name, row]));
  const spendingReview = report.channels.flatMap(row => {
    const baseline = previousByChannel.get(row.name);
    if (!baseline || baseline.results === null || row.results === null
      || row.spend <= baseline.spend || row.results >= baseline.results) return [];
    return [{ name: row.name, spendChange: row.spend - baseline.spend, resultChange: row.results - baseline.results }];
  }).sort((a, b) => b.spendChange - a.spendChange);
  const money = (value: number | null) => value === null ? "—" : `${formatter.format(value)} ${currency}`;
  const roas = (value: number | null) => value === null ? "—" : `${formatter.format(value)}배`;
  const download = () => downloadCsv("campaign-report.csv", [
    ["기간 시작", "기간 종료", "통화", "결과 유형", "채널", "광고비", "클릭", "결과", "광고 기여 매출", "CPC", "CPR", "ROAS (배)"],
    ...[{ name: "전체", ...total }, ...report.channels].map(row => [
      report.start, report.end, currency, resultType, row.name, row.spend, row.clicks, row.results, row.revenue, row.cpc, row.cpr, row.roas,
    ]),
  ]);

  return <section className="mt-8 space-y-5" aria-labelledby="campaign-report">
    <h2 id="campaign-report" className="text-2xl font-bold">내 캠페인 보고서</h2>
    <p className="break-all text-sm text-slate-600">{report.name} · {report.start} ~ {report.end} · {report.rows}행 · 결과 유형 {resultType}</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <Metric label="클릭당 비용 (CPC)" value={money(total.cpc)} note="전체 광고비 ÷ 전체 클릭 수" />
      <Metric label="결과당 비용 (CPR)" value={money(total.cpr)} note={`전체 광고비 ÷ 전체 ${resultType} 수`} />
      <Metric tone="alternative" label="광고비 대비 매출 (ROAS)" value={roas(total.roas)} note="전체 광고 기여 매출 ÷ 전체 광고비" />
    </div>
    {previous ? <Panel title="저장한 두 기간 비교" note={`${previous.start} ~ ${previous.end} 대비 ${report.start} ~ ${report.end}의 변화 · 기간 길이가 다를 수 있습니다.`}>
      <DataTable caption="전체 캠페인 지표의 변화" headings={["지표", "비교 기준", "선택한 보고서", "변화"]} numeric={[1, 2, 3]} rows={[
        ["광고비", money(previous.total.spend), money(total.spend), delta(total.spend, previous.total.spend, ` ${currency}`)],
        ["CPC", money(previous.total.cpc), money(total.cpc), delta(total.cpc, previous.total.cpc, ` ${currency}`)],
        ["CPR", money(previous.total.cpr), money(total.cpr), delta(total.cpr, previous.total.cpr, ` ${currency}`)],
        ["ROAS", roas(previous.total.roas), roas(total.roas), delta(total.roas, previous.total.roas, "배")],
      ]} />
      {spendingReview.length ? <div className="mt-4 rounded-lg border border-amber-100 bg-amber-50 p-4 text-sm text-amber-950">
        <h3 className="font-semibold">광고비는 늘고 결과는 줄어든 채널</h3>
        <ul className="mt-2 space-y-1">
          {spendingReview.map(item => <li key={item.name} className="break-words">
            <strong>{item.name}</strong> · 광고비 +{money(item.spendChange)} · {resultType} {formatter.format(item.resultChange)}건
          </li>)}
        </ul>
      </div> : null}
    </Panel> : null}
    <Panel title="채널별 광고 성과" note="입력값이 부족하거나 분모가 0인 지표는 ‘—’로 표시합니다. 기여 매출은 업로드 파일에 기록된 값입니다.">
      <div className="mb-4 grid gap-3 sm:grid-cols-2 print:hidden">
        <label className="grid gap-1 text-sm font-medium">채널 필터
          <select className="rounded-md border border-slate-300 p-2" value={channel} onChange={event => setChannel(event.target.value)}>
            <option value="">전체 채널</option>
            {report.channels.map(row => <option key={row.name}>{row.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">채널 정렬
          <select className="rounded-md border border-slate-300 p-2" value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
            <option value="spend">광고비 높은 순</option><option value="cpc">CPC 높은 순</option>
            <option value="cpr">CPR 높은 순</option><option value="roas">ROAS 높은 순</option>
          </select>
        </label>
      </div>
      <DataTable caption={`채널별 광고비와 성과 · 결과 유형 ${resultType}`}
        numeric={[1, 2, 3, 4, 5, 6, 7, 8]} headings={["채널", "광고비", "비중", "클릭", "결과", "광고 기여 매출", "CPC", "CPR", "ROAS"]}
        rows={channels.map(row => [
          row.name, money(row.spend), total.spend ? `${formatter.format(row.spend / total.spend * 100)}%` : "—",
          row.clicks === null ? "—" : `${formatter.format(row.clicks)}회`, row.results === null ? "—" : `${formatter.format(row.results)}건`, money(row.revenue),
          money(row.cpc), money(row.cpr), roas(row.roas),
        ])} />
    </Panel>
    <div className="flex flex-wrap gap-3 print:hidden">
      <button type="button" className="btn" onClick={download}>보고서 CSV 내보내기</button>
      <PrintReportButton />
    </div>
  </section>;
}

export function CampaignWorkspace() {
  const { token, login, clearSession } = useWorkspaceSession();
  const [reports, setReports] = useState<Report[]>([]);
  const [selectedId, setSelectedId] = useState<number>();
  const [previousId, setPreviousId] = useState<number>();
  const [prepared, setPrepared] = useState<Upload>();
  const [notice, setNotice] = useState("");
  const [defaultChannel, setDefaultChannel] = useState("");
  const report = reports.find(item => item.id === selectedId) ?? reports[0];
  const comparisons = reports.filter(item => item.id !== report?.id && item.currency === report?.currency
    && item.resultType === report?.resultType);
  const previous = comparisons.find(item => item.id === previousId);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const workspace = await campaignRequest<Workspace>("/report", { token });
        if (active) setReports(workspace.reports);
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) clearSession();
        else setMessage((error as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [token, clearSession]);

  async function previewFile(file: File | undefined) {
    setPrepared(undefined);
    setDefaultChannel("");
    setNotice("");
    setMessage("");
    if (!file) return;
    if (!/\.(csv|tsv)$/i.test(file.name) || file.size === 0 || file.size > 1_000_000) {
      setMessage("1 MB 이하의 CSV 또는 TSV 파일을 선택하세요.");
      return;
    }
    setBusy(true);
    try {
      const { csv, encoding } = decodeCampaignFile(await file.arrayBuffer());
      const preview = await campaignRequest<Preview>("/report/preview", { token, body: { csv } });
      setPrepared({ file, csv, encoding, preview, mapping: preview.mapping });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) clearSession();
      setMessage(error instanceof TypeError ? "파일의 문자 형식을 읽을 수 없습니다. UTF-8 CSV로 저장한 뒤 다시 선택하세요." : (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prepared) return;
    const values = new FormData(event.currentTarget);
    setMessage("");
    setNotice("");
    setBusy(true);
    try {
      const workspace = await campaignRequest<Workspace>("/report", {
        token,
        body: {
          csv: prepared.csv, mapping: prepared.mapping, defaultChannel, name: prepared.file.name,
          currency: String(values.get("currency")).trim().toUpperCase(), resultType: values.get("resultType"),
        },
      });
      setReports(workspace.reports);
      setSelectedId(workspace.report?.id);
      setPreviousId(undefined);
      setNotice("캠페인 보고서를 저장했습니다. 아래에서 기간과 채널별 지표를 확인할 수 있습니다.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) clearSession();
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const requiredFields = campaignFields.filter(([key]) => key === "date" || key === "spend");
  const assigned = Object.values(prepared?.mapping ?? {});
  const missing = requiredFields.filter(([key]) => !prepared?.mapping[key]).map(([, label]) => label);
  const duplicateColumns = assigned.length !== new Set(assigned).size;
  const needsChannel = !prepared?.mapping.channel && !defaultChannel.trim();
  const field = "mt-1 block w-full rounded-md border border-slate-300 p-2";
  return <>
    {message ? <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 print:hidden">{message}</p> : null}
    {notice ? <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 print:hidden">{notice}</p> : null}
    {loading ? <p role="status">작업 공간을 확인하고 있습니다.</p> : <>
      <div id="campaign-import" className="scroll-mt-20 print:hidden">
        <Panel title="캠페인 데이터 가져오기" note={`${login} 계정 · 계정별 보고서 이력`}>
          <form onSubmit={upload} className="grid gap-4">
            <p className="text-sm leading-6 text-slate-600">날짜와 광고비가 들어 있는 CSV 또는 TSV를 선택하세요. 채널 열이 없는 파일에는 하나의 채널명을 지정할 수 있습니다. 연결한 열이 맞는지 첫 3개 행에서 확인하세요. 결과는 구매나 가입 등 한 가지 유형으로 통일하세요.</p>
            <button type="button" className="btn justify-self-start" onClick={() => downloadCsv("campaign-template.csv", template)}>캠페인 CSV 양식 받기</button>
            <label className="text-sm font-medium">캠페인 성과 파일<input type="file" name="campaign" className={field} accept=".csv,.tsv,text/csv,text/tab-separated-values" disabled={busy} onChange={event => void previewFile(event.target.files?.[0])} /></label>
            {prepared ? <>
              <p className="break-words text-sm font-medium text-slate-700">{prepared.file.name} · {prepared.encoding} · 제목 {prepared.preview.headerRow}행</p>
              <fieldset className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-3">
                <legend className="px-1 text-sm font-semibold">파일 열 연결</legend>
                {campaignFields.map(([key, label]) => <label key={key} className="text-sm font-medium">
                  {label} {key === "date" || key === "spend" ? "(필수)" : key === "channel" ? "(열 또는 직접 입력)" : "(선택)"}
                  <select className={field} value={prepared.mapping[key] ?? ""} onChange={event => {
                    const value = event.target.value;
                    setPrepared(current => {
                      if (!current) return current;
                      const mapping = { ...current.mapping };
                      if (value) mapping[key] = value;
                      else delete mapping[key];
                      return { ...current, mapping };
                    });
                  }}>
                    <option value="">연결 안 함</option>
                    {prepared.preview.fields.map(name => <option key={name}>{name}</option>)}
                  </select>
                </label>)}
              </fieldset>
              {!prepared.mapping.channel ? <label className="text-sm font-medium">
                파일 전체에 적용할 채널명
                <input className={field} value={defaultChannel} onChange={event => setDefaultChannel(event.target.value)}
                  maxLength={80} placeholder="예: Google Ads 검색" required />
              </label> : null}
              <p className="text-xs text-slate-600">같은 날짜·채널에 여러 캠페인이 있으면 캠페인 ID 또는 이름을 연결하세요.</p>
              {missing.length || duplicateColumns || needsChannel ? <p role="status" className="text-sm text-amber-900">
                {missing.length ? `먼저 연결할 열: ${missing.join(", ")}.` : duplicateColumns ? "같은 열을 여러 항목에 연결했습니다. 다른 열을 선택하세요." : "채널 열을 연결하거나 파일 전체에 적용할 채널명을 입력하세요."}
              </p> : <p role="status" className="text-sm text-emerald-900">필수 열이 연결됐습니다. 표시된 값과 통화를 확인하세요.</p>}
              <DataTable caption="업로드 전에 확인할 첫 3개 행" headings={campaignFields.map(([, label]) => label)}
                rows={prepared.preview.sample.map(row => campaignFields.map(([key]) => key === "channel" && !prepared.mapping.channel ? defaultChannel.trim() || "—" : row[prepared.preview.fields.indexOf(prepared.mapping[key] ?? "")] || "—"))} />
            </> : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">통화 코드<input name="currency" className={field} defaultValue={report?.currency ?? "KRW"} maxLength={3} required /></label>
              <label className="text-sm font-medium">결과 유형<input name="resultType" className={field} defaultValue={report?.resultType ?? "구매"} maxLength={40} required /></label>
            </div>
            <div className="flex flex-wrap gap-3">
              <button className="btn btn-primary" disabled={busy || !prepared || missing.length > 0 || duplicateColumns || needsChannel}>{busy ? "처리 중…" : "검사하고 보고서 저장"}</button>
            </div>
          </form>
        </Panel>
      </div>
      {report ? <>
        <div className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 print:hidden">
          <label className="text-sm font-medium">저장된 캠페인 보고서
            <select className={field} value={report.id} onChange={event => { setSelectedId(Number(event.target.value)); setPreviousId(undefined); }}>
              {reports.map(item => <option key={item.id} value={item.id}>{item.name} · {item.start} ~ {item.end} · {item.id}번</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">비교 기준 보고서
            <select className={field} value={previous?.id ?? ""} onChange={event => setPreviousId(event.target.value ? Number(event.target.value) : undefined)}>
              <option value="">{comparisons.length ? "선택 안 함" : "같은 통화와 결과 유형의 다른 보고서 없음"}</option>
              {comparisons.map(item => <option key={item.id} value={item.id}>{item.name} · {item.start} ~ {item.end} · {item.id}번</option>)}
            </select>
          </label>
        </div>
        <CampaignReport key={report.id} report={report} previous={previous} />
      </> : null}
    </>}
  </>;
}
