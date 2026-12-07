import { decimalCents } from "./export-csv.ts";
import { evaluateAllocation, parseBudget, shareText, type SimulatorConfig } from "./simulator.ts";

export const fields = {
  channel: ["채널명", "채널", "광고채널", "매체", "매체명", "광고매체", "channel", "channel name", "media", "platform"],
  amount: ["기존예산", "채널예산", "기준예산", "예산", "광고비", "기존금액", "budget", "spend", "baseline budget", "current budget"],
  share: ["기존비중", "기준비중", "예산비중", "배분비중", "비중", "share", "baseline share", "allocation", "weight"],
  minShare: ["최소비중", "하한비중", "min share", "minimum share", "min percentage"],
  maxShare: ["최대비중", "상한비중", "max share", "maximum share", "max percentage"],
  minAmount: ["최소금액", "최소예산", "하한금액", "min budget", "min amount", "minimum budget"],
  maxAmount: ["최대금액", "최대예산", "상한금액", "max budget", "max amount", "maximum budget"],
} as const;
export type Field = keyof typeof fields;
export type Mapping = Partial<Record<Field, number>>;
type Table = readonly (readonly unknown[])[];

const normalize = (text: string) => text.normalize("NFKC").toLowerCase()
  .replace(/\((?:%|원|krw|usd|eur|jpy)\)|[\s_%/-]/g, "");
const fieldNames = Object.keys(fields) as Field[];

export function detectMapping(row: readonly unknown[]): Mapping {
  const headers = row.map(value => typeof value === "string" ? normalize(value) : "");
  const result: Mapping = {};
  for (const field of fieldNames) {
    const aliases = fields[field].map(normalize);
    const matches = headers.flatMap((header, index) => aliases.includes(header) ? [index] : []);
    if (matches.length === 1) result[field] = matches[0];
  }
  return result;
}

export function detectHeader(rows: Table) {
  let best = { index: 0, score: 0 };
  rows.slice(0, 30).forEach((row, index) => {
    const map = detectMapping(row);
    const score = Object.keys(map).length;
    if (map.channel !== undefined && (map.amount !== undefined || map.share !== undefined) && score > best.score) best = { index, score };
  });
  return best;
}

const blank = (value: unknown) => value == null || (typeof value === "string" && !value.trim());

function amount(value: unknown) {
  const text = typeof value === "number" || typeof value === "string" ? String(value).trim() : "";
  const clean = /^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(text) ? text.replaceAll(",", "") : text;
  if (/^0+(?:\.0{1,2})?$/.test(clean)) return BigInt(0);
  const cents = parseBudget(clean).cents;
  if (cents === null) throw new Error("금액은 통화 기호 없이 0 이상의 숫자로 입력하세요.");
  return cents;
}

function share(value: unknown, ratio: boolean) {
  const text = typeof value === "number" || typeof value === "string" ? String(value).trim() : "";
  const percent = text.endsWith("%");
  const numeric = percent ? text.slice(0, -1).trim() : text;
  if (!/^\d+(?:\.\d+)?$/.test(numeric)) throw new Error("비중 값을 확인하세요.");
  const [whole, fraction = ""] = numeric.split(".");
  const digits = ratio && !percent ? 4 : 2;
  if (fraction.slice(digits).replace(/0/g, "")) throw new Error("비중은 % 기준 소수 둘째 자리까지 지원합니다.");
  const units = BigInt(whole) * BigInt(10 ** digits) + BigInt(fraction.slice(0, digits).padEnd(digits, "0"));
  if (units > BigInt(10000)) throw new Error("비중은 0~100% 범위여야 합니다.");
  return Number(units);
}

export function importWorkbookBudget(rows: Table, header: number, mapping: Mapping, options: {
  budget: string; currency: string; weeks: string; ratio: boolean; name: string;
}): SimulatorConfig {
  if (mapping.channel === undefined || (mapping.amount === undefined && mapping.share === undefined)) {
    throw new Error("채널과 기존 예산 또는 기존 비중의 열을 지정하세요.");
  }
  const columns = Object.values(mapping).filter(column => column !== undefined);
  if (new Set(columns).size !== columns.length) throw new Error("각 항목에 서로 다른 열을 지정하세요.");
  if (!/^[A-Z]{3}$/.test(options.currency)) throw new Error("통화 코드를 입력하세요. 예: KRW, USD.");
  const weeks = Number(options.weeks);
  if (!/^\d+$/.test(options.weeks) || weeks < 1 || weeks > 520) throw new Error("계획 기간은 1~520주 사이로 입력하세요.");

  const seen = new Set<string>();
  const items = rows.slice(header + 1).flatMap((row, index) => {
    const value = (field: Field) => row[mapping[field] ?? -1];
    if (columns.every(column => blank(row[column]))) return [];
    const label = String(value("channel") ?? "").trim();
    if (/^(합계|총계|소계|total|grand total|subtotal)$/i.test(label)) return [];
    try {
      if (typeof value("channel") !== "string" || !label || label.length > 80) throw new Error("채널명은 1~80자 텍스트여야 합니다.");
      const key = label.normalize("NFKC").toLowerCase();
      if (seen.has(key)) throw new Error(`${label} 채널이 중복됩니다. 채널당 한 행으로 정리하세요.`);
      seen.add(key);
      const existing = mapping.amount === undefined ? null : amount(value("amount"));
      const units = mapping.share === undefined ? null : share(value("share"), options.ratio);
      const minUnits = blank(value("minShare")) ? 0 : share(value("minShare"), options.ratio);
      const maxUnits = blank(value("maxShare")) ? 10000 : share(value("maxShare"), options.ratio);
      const min = blank(value("minAmount")) ? undefined : amount(value("minAmount"));
      const max = blank(value("maxAmount")) ? undefined : amount(value("maxAmount"));
      if (minUnits > maxUnits || (min !== undefined && max !== undefined && min > max)) throw new Error("최소값이 최대값보다 큽니다.");
      return [{ label, existing, units, minUnits, maxUnits, minAmountCents: min?.toString(), maxAmountCents: max?.toString() }];
    } catch (error) {
      throw new Error(`${header + index + 2}행 · ${(error as Error).message}`);
    }
  });
  if (!items.length || items.length > 100) throw new Error("채널을 1~100개 입력하세요.");
  const sum = items.reduce((total, item) => total + (item.existing ?? BigInt(0)), BigInt(0));
  const budget = decimalCents(options.budget.trim() ? amount(options.budget) : sum);
  if (parseBudget(budget).cents === null) throw new Error("양수 총예산을 입력하세요. 비중만 있는 파일에는 총예산이 필요합니다.");
  if (mapping.amount !== undefined && sum === BigInt(0) && mapping.share === undefined) throw new Error("기존 예산 합계가 0입니다.");
  if (mapping.share !== undefined && items.reduce((total, item) => total + item.units!, 0) !== 10000) {
    throw new Error("기존 비중 합계가 100%여야 합니다. 비중 입력 방식을 확인하세요.");
  }

  // Largest remainder preserves 100% when converting currency amounts to shares.
  const products = items.map(item => (item.existing ?? BigInt(0)) * BigInt(10000));
  const amountUnits = sum > BigInt(0) ? products.map(product => Number(product / sum)) : [];
  if (amountUnits.length) {
    const order = products.map((product, i) => ({ i, rest: product % sum })).sort((a, b) => a.rest === b.rest ? a.i - b.i : a.rest > b.rest ? -1 : 1);
    const remaining = 10000 - amountUnits.reduce((a, b) => a + b, 0);
    order.slice(0, remaining).forEach(({ i }) => amountUnits[i]++);
  }
  if (mapping.amount !== undefined && mapping.share !== undefined && items.some((item, i) => Math.abs(item.units! - amountUnits[i]) > 1 || !amountUnits.length)) {
    throw new Error("기존 금액과 비중이 일치하지 않습니다. 기준으로 사용할 열 하나를 지정하세요.");
  }

  const channels = items.map(({ label, units, minUnits, maxUnits, minAmountCents, maxAmountCents }, i) => {
    const s0 = shareText(units ?? amountUnits[i]);
    return { id: `CH${i + 1}`, label, s0, bounded: s0, minUnits, maxUnits, minAmountCents, maxAmountCents };
  });
  const config: SimulatorConfig = { datasetName: options.name, currency: options.currency, weeks, budget, channels };
  const { bounds } = evaluateAllocation(config, budget, channels.map(channel => channel.s0));
  if (bounds.some(bound => bound.minUnits > bound.maxUnits)
    || bounds.reduce((total, bound) => total + bound.minUnits, 0) > 10000
    || bounds.reduce((total, bound) => total + bound.maxUnits, 0) < 10000) {
    throw new Error("현재 총예산에서 모든 채널의 최소·최대 조건을 지키면서 100% 배분할 수 없습니다.");
  }
  return config;
}
