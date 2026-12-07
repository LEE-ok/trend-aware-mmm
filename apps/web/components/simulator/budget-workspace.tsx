"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BudgetSimulator } from "@/components/budget-simulator";
import { useBudgetProjects } from "@/components/simulator/use-budget-projects";
import { WorkbookImport } from "@/components/simulator/workbook-import";
import type { SimulatorConfig } from "@/lib/simulator";

type BudgetWorkspaceProps = { demo: SimulatorConfig; importFirst?: boolean };

export function BudgetWorkspace(props: BudgetWorkspaceProps) {
  return <Suspense fallback={<p role="status">예산 기준을 불러오는 중입니다.</p>}>
    <BudgetWorkspaceContent {...props} />
  </Suspense>;
}

function BudgetWorkspaceContent({ demo, importFirst = false }: BudgetWorkspaceProps) {
  const projects = useBudgetProjects(demo);
  const [revision, setRevision] = useState(0);
  const [showImport, setShowImport] = useState(importFirst);
  const [error, setError] = useState("");
  const linkedProject = useSearchParams().get("project");
  const active = [demo, ...projects.configs].find(item => item.datasetId === linkedProject) ?? projects.active;
  const imported = active.datasetId !== demo.datasetId;

  function select(config: SimulatorConfig) {
    const failure = projects.update(config);
    setError(failure ?? "");
    if (!failure) {
      if (linkedProject) {
        const url = new URL(window.location.href);
        url.searchParams.delete("project");
        window.history.replaceState(null, "", url);
      }
      setRevision(value => value + 1);
      setShowImport(false);
    }
  }

  const controls = <>
    {projects.configs.length ? <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
      예산 프로젝트
      <select className="max-w-60 rounded-md border border-slate-300 bg-white p-2 text-sm"
        value={active.datasetId} onChange={event => {
          const selected = projects.configs.find(config => config.datasetId === event.target.value) ?? demo;
          select(selected);
        }}>
        <option value={demo.datasetId}>{demo.datasetName}</option>
        {projects.configs.map(config => <option key={config.datasetId} value={config.datasetId}>{config.datasetName}</option>)}
      </select>
    </label> : null}
    <button className="btn" type="button" aria-expanded={showImport} onClick={() => setShowImport(open => !open)}>
      {showImport ? "엑셀 가져오기 닫기" : "엑셀로 내 예산 기준 불러오기"}
    </button>
  </>;

  const importer = <>
    {error || projects.unavailable ? <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
      {error || "저장한 예산 프로젝트를 읽을 수 없습니다."}
    </p> : null}
    {showImport ? <WorkbookImport onApply={select} /> : null}
  </>;

  return !importFirst || imported
    ? <BudgetSimulator key={`${active.datasetId}-${revision}`} config={active} isDemo={!imported} sourceControls={controls} importPanel={importer} />
    : <><div className="mb-4 flex flex-wrap items-center gap-3">{controls}</div>{importer}</>;
}
