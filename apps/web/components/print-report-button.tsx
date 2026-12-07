"use client";

export function PrintReportButton({ section }: { section?: "personal-budget" | "demo-budget" }) {
  function print() {
    if (section) {
      document.body.dataset.printBudget = section;
      window.addEventListener("afterprint", () => { delete document.body.dataset.printBudget; }, { once: true });
    } else delete document.body.dataset.printBudget;
    window.print();
  }

  return <button type="button" className="btn btn-primary print:hidden" onClick={print}>
    인쇄 또는 PDF 저장
  </button>;
}
