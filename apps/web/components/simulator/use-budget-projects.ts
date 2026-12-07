"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useWorkspaceSession } from "@/components/workspace-session";
import { decodeBudgetProjects } from "@/lib/budget-projects";
import type { SimulatorConfig } from "@/lib/simulator";

const changeEvent = "budget-studio:projects:change";
const unavailable = Symbol("unavailable");

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(changeEvent, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(changeEvent, callback);
  };
}

export function useBudgetProjects(demo: SimulatorConfig) {
  const { login } = useWorkspaceSession();
  const key = `budget-studio:projects:v1:${login}`;
  const read = useCallback(() => {
    try { return localStorage.getItem(key); } catch { return unavailable; }
  }, [key]);
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const state = useMemo(() => {
    try { return raw === unavailable ? null : decodeBudgetProjects(raw); } catch { return null; }
  }, [raw]);

  function update(config: SimulatorConfig) {
    try {
      const latest = decodeBudgetProjects(localStorage.getItem(key));
      const configs = config.datasetId === demo.datasetId
        ? latest.configs
        : [config, ...latest.configs.filter(item => item.datasetId !== config.datasetId)];
      if (configs.length > 20) return "이 브라우저에는 예산 프로젝트를 최대 20개 저장할 수 있습니다.";
      const encoded = JSON.stringify({ version: 1, activeId: config.datasetId === demo.datasetId ? null : config.datasetId, configs });
      decodeBudgetProjects(encoded);
      localStorage.setItem(key, encoded);
      window.dispatchEvent(new Event(changeEvent));
      return null;
    } catch {
      return "예산 프로젝트를 저장할 수 없습니다. 브라우저 저장 공간과 권한을 확인하세요.";
    }
  }

  return {
    active: state?.configs.find(item => item.datasetId === state.activeId) ?? demo,
    configs: state?.configs ?? [],
    unavailable: state === null,
    update,
  };
}
