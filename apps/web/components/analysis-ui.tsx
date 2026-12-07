import type { ReactNode } from "react";

export function AnalysisHeading({ title, children }: { title: string; children: ReactNode }) {
  return <header className="analysis-heading">
    <h1>{title}</h1>
    <p>{children}</p>
  </header>;
}

export function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <section className="analysis-panel">
    <h2>{title}</h2>
    {note ? <p className="analysis-panel-note">{note}</p> : null}
    <div className="mt-5">{children}</div>
  </section>;
}

export function Metric({ label, value, note, tone = "neutral" }: {
  label: string; value: string; note: string; tone?: "neutral" | "baseline" | "alternative" | "warning";
}) {
  return <div className="metric-card" data-tone={tone}>
    <p className="metric-label">{label}</p>
    <p className="metric-value">{value}</p>
    <p className="metric-note">{note}</p>
  </div>;
}

export function SourceLabel({ children }: { children: ReactNode }) {
  return <span className="source-label">{children}</span>;
}

export function DataTable({ caption, headings, rows, numeric = [] }: {
  caption: string; headings: string[]; rows: ReactNode[][]; numeric?: readonly number[];
}) {
  return <div className="analysis-table-frame">
    <p className="analysis-table-hint">표를 좌우로 스크롤하면 나머지 열을 볼 수 있습니다.</p>
    <div className="analysis-table-scroll" role="region" aria-label={caption} tabIndex={0}>
      <table className="analysis-table">
        <caption>{caption}</caption>
        <thead><tr>{headings.map((heading, i) => <th scope="col" className={numeric.includes(i) ? "numeric-cell" : undefined} key={heading}>{heading}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, i) => i === 0
          ? <th scope="row" key={i}>{cell}</th>
          : <td className={numeric.includes(i) ? "numeric-cell" : undefined} key={i}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  </div>;
}
