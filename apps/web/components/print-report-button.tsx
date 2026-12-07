"use client";

export function PrintReportButton() {
  return <button type="button" className="btn btn-primary print:hidden" onClick={() => window.print()}>
    인쇄 또는 PDF 저장
  </button>;
}
