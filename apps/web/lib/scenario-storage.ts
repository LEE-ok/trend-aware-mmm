import type { SimulatorConfig } from "./simulator";
export const STORAGE_KEY = "budget-studio:plans:v1";
export const accountPlanKey = (login: string) => `${STORAGE_KEY}:account:${login}`;
export type SavedPlan = {
  version: 1; id: string; name: string; datasetId: string; currency: string; weeks: number;
  channelIds: string[]; budget: string; shares: string[]; locked: boolean[]; autoBalance: boolean; savedAt: string;
};
export function decodePlans(raw: string | null): SavedPlan[] {
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length > 100) throw new Error("저장된 배분안 형식을 확인할 수 없습니다.");
  const validated = parsed.filter((p): p is SavedPlan => {
    if (!p || typeof p !== "object") return false;
    const v = p as Partial<SavedPlan>;
    return v.version === 1 && typeof v.id === "string" && typeof v.name === "string" && v.name.length <= 80 && typeof v.datasetId === "string" && typeof v.currency === "string" && Number.isInteger(v.weeks) && v.weeks! > 0 && typeof v.budget === "string" && v.budget.length <= 32 && Array.isArray(v.channelIds) && v.channelIds.length > 0 && v.channelIds.length <= 100 && v.channelIds.every(x => typeof x === "string") && Array.isArray(v.shares) && v.shares.length === v.channelIds.length && v.shares.every(x => typeof x === "string" && x.length <= 32) && Array.isArray(v.locked) && v.locked.length === v.channelIds.length && v.locked.every(x => typeof x === "boolean") && typeof v.autoBalance === "boolean" && typeof v.savedAt === "string" && Number.isFinite(Date.parse(v.savedAt));
  });
  if (validated.length !== parsed.length || new Set(validated.map(p => p.id)).size !== validated.length) throw new Error("저장된 배분안에 호환되지 않거나 손상된 항목이 있습니다.");
  return validated;
}
export function compatiblePlan(plan: SavedPlan, config: SimulatorConfig) {
  return plan.datasetId === config.datasetId && plan.currency === config.currency && plan.weeks === config.weeks && plan.channelIds.join("|") === config.channels.map(c => c.id).join("|");
}
