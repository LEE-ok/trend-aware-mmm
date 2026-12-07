import { evaluateAllocation, shareText, type SimulatorConfig } from "./simulator.ts";

export function decimalCents(value: bigint): string {
  const absolute = value < BigInt(0) ? -value : value;
  return `${value < BigInt(0) ? "-" : ""}${absolute / BigInt(100)}.${String(absolute % BigInt(100)).padStart(2, "0")}`;
}
// Neutralize spreadsheet formulas in user supplied text as well as quote separators.
export function csvCell(value: string) { return `"${(/^[\s]*[=+@-]/.test(value) && !/^-?\d+(?:\.\d+)?$/.test(value) ? "'" : "") + value.replaceAll('"', '""')}"`; }
export function allocationCsv(config: SimulatorConfig, name: string, budget: string, shares: string[], locked: boolean[]) {
  const result = evaluateAllocation(config, budget, shares);
  if (!result.amounts || !result.baseline) throw new Error("유효한 예산과 비중을 입력한 뒤 다운로드하세요.");
  const header = ["Plan", "Dataset", "Currency", "Weeks", "Total budget", "Channel", "Baseline share (%)", "Share (%)", "Baseline amount", "Amount", "Change amount", "Change (%)", "Locked", "Min (%)", "Max (%)", "Constraint", "Allocation status"];
  const hasAmountBounds = config.channels.some(channel => channel.minAmountCents !== undefined || channel.maxAmountCents !== undefined);
  if (hasAmountBounds) header.push("Min amount", "Max amount");
  const rows = config.channels.map((c, i) => {
    const base = result.baseline![i], amount = result.amounts![i];
    return [name, config.datasetName ?? "", config.currency ?? "USD", String(config.weeks), decimalCents(result.budget.cents!), c.id, c.s0, shareText(result.units[i]), decimalCents(base), decimalCents(amount), decimalCents(amount - base), base === BigInt(0) ? "N/A" : (Number(amount - base) / Number(base) * 100).toFixed(2), String(locked[i]), shareText(result.bounds[i].minUnits), shareText(result.bounds[i].maxUnits), result.constraints[i].valid ? "Within bounds" : "Outside bounds", result.ready ? "Valid allocation" : "Draft", ...(hasAmountBounds ? [
      c.minAmountCents === undefined ? "" : decimalCents(BigInt(c.minAmountCents)),
      c.maxAmountCents === undefined ? "" : decimalCents(BigInt(c.maxAmountCents)),
    ] : [])];
  });
  return "\uFEFF" + [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
}
