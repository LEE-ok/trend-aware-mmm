type Bound = { minUnits: number; maxUnits: number };
export type BalanceResult = { ok: true; units: number[] } | { ok: false; error: string };

/** Bounded integer water filling. Locks and an edited channel are exact constants. */
export function balanceAllocation(current: number[], bounds: Bound[], locked: boolean[], edit?: { index: number; units: number }): BalanceResult {
  const n = current.length;
  if (!n || bounds.length !== n || locked.length !== n || current.some(v => !Number.isInteger(v) || v < 0 || v > 10000) || bounds.some(b => !Number.isInteger(b.minUnits) || !Number.isInteger(b.maxUnits) || b.minUnits < 0 || b.maxUnits > 10000 || b.minUnits > b.maxUnits)) return { ok: false, error: "유효한 비중과 운영 범위를 확인하세요." };
  if (edit && (!Number.isInteger(edit.index) || edit.index < 0 || edit.index >= n || locked[edit.index] || !Number.isInteger(edit.units) || edit.units < bounds[edit.index].minUnits || edit.units > bounds[edit.index].maxUnits)) return { ok: false, error: "변경할 비중이 운영 범위를 벗어나거나 채널이 잠겨 있습니다." };
  if ((!edit || current[edit.index] === edit.units) && current.reduce((a, b) => a + b, 0) === 10000 && current.every((v, i) => v >= bounds[i].minUnits && v <= bounds[i].maxUnits)) return { ok: true, units: [...current] };
  const fixed = locked.map((v, i) => v || edit?.index === i);
  const result = current.map((v, i) => edit?.index === i ? edit.units : fixed[i] ? v : bounds[i].minUnits);
  if (result.some((v, i) => fixed[i] && (v < bounds[i].minUnits || v > bounds[i].maxUnits))) return { ok: false, error: "잠긴 채널의 비중이 운영 범위를 벗어납니다. 잠금을 해제하고 수정하세요." };
  let remaining = 10000 - result.reduce((a, b) => a + b, 0);
  let free = result.map((_, i) => i).filter(i => !fixed[i] && result[i] < bounds[i].maxUnits);
  if (remaining < 0 || free.reduce((s, i) => s + bounds[i].maxUnits - result[i], 0) < remaining) return { ok: false, error: "잠금과 최소·최대 비중을 유지하면서 합계를 100%로 맞출 수 없습니다." };
  while (remaining > 0 && free.length) {
    const sumWeights = free.reduce((s, i) => s + current[i], 0);
    const weights = free.map(i => sumWeights ? current[i] : 1);
    const denominator = sumWeights || free.length;
    const capped = free.filter((i, k) => remaining * weights[k] / denominator >= bounds[i].maxUnits - result[i]);
    if (capped.length) {
      for (const i of capped) { remaining -= bounds[i].maxUnits - result[i]; result[i] = bounds[i].maxUnits; }
      free = free.filter(i => !capped.includes(i));
      continue;
    }
    const fractions = free.map((i, k) => ({ i, amount: remaining * weights[k] / denominator }));
    let used = 0;
    for (const { i, amount } of fractions) { const whole = Math.floor(amount); result[i] += whole; used += whole; }
    const rest = remaining - used;
    fractions.sort((a, b) => (b.amount % 1) - (a.amount % 1) || a.i - b.i);
    for (let k = 0; k < rest; k++) result[fractions[k].i]++;
    remaining = 0;
  }
  return remaining === 0 ? { ok: true, units: result } : { ok: false, error: "조정할 수 있는 채널이 없습니다." };
}

/** Amount inputs map to the nearest 0.01 percentage point, using integer cents. */
export function amountToUnits(amount: bigint, total: bigint): number | null {
  if (total <= BigInt(0) || amount < BigInt(0) || amount > total) return null;
  return Number((amount * BigInt(10000) + total / BigInt(2)) / total);
}
