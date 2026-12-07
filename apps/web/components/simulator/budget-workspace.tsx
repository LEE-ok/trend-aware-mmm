"use client";

import { useState } from "react";
import { BudgetSimulator } from "@/components/budget-simulator";
import { WorkbookImport } from "@/components/simulator/workbook-import";
import type { SimulatorConfig } from "@/lib/simulator";

export function BudgetWorkspace({ demo, importFirst = false }: { demo: SimulatorConfig; importFirst?: boolean }) {
  const [active, setActive] = useState({ config: demo, revision: 0 });
  const [showImport, setShowImport] = useState(importFirst);
  const imported = active.config.datasetId !== demo.datasetId;

  const controls = <>
    <button className="btn" type="button" aria-expanded={showImport} onClick={() => setShowImport(open => !open)}>
      {showImport ? "엑셀 가져오기 닫기" : "엑셀로 내 예산 기준 불러오기"}
    </button>
    {imported ? <button className="btn" type="button" onClick={() => {
      setActive(current => ({ config: demo, revision: current.revision + 1 }));
      if (importFirst) setShowImport(true);
    }}>{importFirst ? "다른 엑셀 기준 가져오기" : "예시로 돌아가기"}</button> : null}
  </>;
  const importer = showImport ? <WorkbookImport onApply={config => {
    setActive(current => ({ config, revision: current.revision + 1 }));
    setShowImport(false);
  }} /> : null;

  return !importFirst || imported
    ? <BudgetSimulator key={active.revision} config={active.config} isDemo={!imported} sourceControls={controls} importPanel={importer} />
    : <><div className="mb-4 flex flex-wrap items-center gap-3">{controls}</div>{importer}</>;
}
