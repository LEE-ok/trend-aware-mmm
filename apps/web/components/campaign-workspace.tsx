"use client";

import { useEffect, useState, type FormEvent } from "react";
import { DataTable, Metric, Panel } from "@/components/analysis-ui";
import { PrintReportButton } from "@/components/print-report-button";
import { csvCell } from "@/lib/export-csv";

import { useWorkspaceSession } from "@/components/workspace-session";
import { ApiError, campaignRequest, type Report, type Workspace } from "@/lib/campaign-api";

const formatter = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 });

function downloadCsv(name: string, rows: (string | number | null)[][]) {
  const csv = "\uFEFF" + rows.map(row => row.map(value => csvCell(String(value ?? ""))).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const template = [
  ["date", "channel", "spend", "clicks", "results", "attributed_revenue"],
  ["2026-11-01", "검색 광고", 100000, 250, 20, 450000],
];

function CampaignReport({ report }: { report: Report }) {
  const { total, currency, resultType } = report;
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
    <Panel title="채널별 광고 성과" note="분모가 0인 지표는 ‘—’로 표시합니다. 기여 매출은 업로드 파일에 기록된 값입니다.">
      <DataTable caption={`채널별 광고비와 성과 · 결과 유형 ${resultType}`}
        numeric={[1, 2, 3, 4, 5, 6, 7, 8]} headings={["채널", "광고비", "비중", "클릭", "결과", "광고 기여 매출", "CPC", "CPR", "ROAS"]}
        rows={report.channels.map(row => [
          row.name, money(row.spend), total.spend ? `${formatter.format(row.spend / total.spend * 100)}%` : "—",
          `${formatter.format(row.clicks)}회`, `${formatter.format(row.results)}건`, money(row.revenue),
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
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const workspace = await campaignRequest<Workspace>("/report", { token });
        if (active) setReport(workspace.report);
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

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const file = values.get("campaign");
    setMessage("");
    if (!(file instanceof File) || !/\.csv$/i.test(file.name) || file.size === 0 || file.size > 1_000_000) {
      setMessage("1 MB 이하의 UTF-8 CSV 파일을 선택하세요.");
      return;
    }
    setBusy(true);
    try {
      const csv = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      const workspace = await campaignRequest<Workspace>("/report", {
        token,
        body: { csv, name: file.name, currency: String(values.get("currency")).trim().toUpperCase(), resultType: values.get("resultType") },
      });
      setReport(workspace.report);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearSession();
      }
      setMessage(error instanceof TypeError ? "UTF-8 형식으로 저장한 CSV를 선택하세요." : (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const field = "mt-1 block w-full rounded-md border border-slate-300 p-2";
  return <>
    {message ? <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 print:hidden">{message}</p> : null}
    {loading ? <p role="status">작업 공간을 확인하고 있습니다.</p> : <>
      <div className="print:hidden">
        <Panel title="캠페인 데이터 가져오기" note={`${login} 계정 · 최신 보고서 집계 1개 저장`}>
          <form onSubmit={upload} className="grid gap-4">
            <p className="text-sm leading-6 text-slate-600">UTF-8 CSV에 날짜·채널별 광고비, 클릭 수, 결과 수, 광고 기여 매출을 넣으세요. 결과는 구매, 가입 등 같은 행동으로 통일하세요. 새 파일을 성공적으로 가져오면 이전 보고서를 갱신합니다.</p>
            <button type="button" className="btn justify-self-start" onClick={() => downloadCsv("campaign-template.csv", template)}>캠페인 CSV 양식 받기</button>
            <label className="text-sm font-medium">캠페인 CSV<input type="file" name="campaign" className={field} accept=".csv,text/csv" required /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">통화 코드<input name="currency" className={field} defaultValue={report?.currency ?? "KRW"} maxLength={3} required /></label>
              <label className="text-sm font-medium">결과 유형<input name="resultType" className={field} defaultValue={report?.resultType ?? "구매"} maxLength={40} required /></label>
            </div>
            <div className="flex flex-wrap gap-3">
              <button className="btn btn-primary" disabled={busy}>{busy ? "처리 중…" : "업로드하고 보고서 저장"}</button>
            </div>
          </form>
        </Panel>
      </div>
      {report ? <CampaignReport report={report} /> : null}
    </>}
  </>;
}
