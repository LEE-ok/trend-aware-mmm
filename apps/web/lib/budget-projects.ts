import { parseBudget, parseShare, type SimulatorConfig } from "./simulator.ts";

export type BudgetProjects = { version: 1; activeId: string | null; configs: SimulatorConfig[] };

export function decodeBudgetProjects(raw: string | null): BudgetProjects {
  if (raw === null) return { version: 1, activeId: null, configs: [] };
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object") throw new Error();
  const state = parsed as BudgetProjects;
  if (state.version !== 1 || !Array.isArray(state.configs) || state.configs.length > 20) throw new Error();

  for (const config of state.configs) {
    if (!config || typeof config.datasetId !== "string" || !/^excel-[a-f0-9]{64}$/.test(config.datasetId)
      || typeof config.datasetName !== "string" || !config.datasetName || config.datasetName.length > 400
      || typeof config.currency !== "string" || !/^[A-Z]{3}$/.test(config.currency)
      || !Number.isInteger(config.weeks) || config.weeks < 1 || config.weeks > 520
      || typeof config.budget !== "string" || parseBudget(config.budget).cents === null
      || !Array.isArray(config.channels) || !config.channels.length || config.channels.length > 100) throw new Error();
    const ids = new Set<string>();
    let totalShare = 0;
    for (const channel of config.channels) {
      if (!channel || typeof channel.id !== "string" || !/^CH[1-9][0-9]{0,2}$/.test(channel.id)
        || ids.has(channel.id) || typeof channel.label !== "string" || !channel.label || channel.label.length > 80
        || typeof channel.s0 !== "string" || channel.bounded !== channel.s0
        || !Number.isInteger(channel.minUnits) || !Number.isInteger(channel.maxUnits)
        || channel.minUnits < 0 || channel.maxUnits > 10000 || channel.minUnits > channel.maxUnits) throw new Error();
      ids.add(channel.id);
      const units = parseShare(channel.s0).units;
      if (units === null) throw new Error();
      totalShare += units;
      for (const amount of [channel.minAmountCents, channel.maxAmountCents]) {
        if (amount !== undefined && (typeof amount !== "string" || !/^\d{1,14}$/.test(amount))) throw new Error();
      }
    }
    if (totalShare !== 10000) throw new Error();
  }
  const ids = new Set(state.configs.map(config => config.datasetId));
  if (ids.size !== state.configs.length || (state.activeId !== null && !ids.has(state.activeId))) throw new Error();
  return state;
}
