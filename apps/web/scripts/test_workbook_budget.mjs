import assert from "node:assert/strict";
import test from "node:test";
import { detectHeader, detectMapping, importWorkbookBudget } from "../lib/workbook-budget.ts";
import { evaluateAllocation } from "../lib/simulator.ts";
import { balanceAllocation } from "../lib/allocation-balance.ts";

const options = { budget: "", currency: "KRW", weeks: "13", ratio: true, name: "채널 계획" };

test("detects Korean headers and imports custom channels with dynamic amount limits", () => {
  const rows = [
    ["1분기 예정 예산"],
    ["채널명", "기존예산 (원)", "최소금액", "최대비중 (%)"],
    ["네이버 검색광고", "600,000", 300000, 0.8],
    ["Meta", 400000, null, 0.7],
    ["합계", 1000000],
  ];
  const { index } = detectHeader(rows);
  assert.equal(index, 1);
  const config = importWorkbookBudget(rows, index, detectMapping(rows[index]), options);
  assert.equal(config.budget, "1000000.00");
  assert.deepEqual(config.channels.map(c => [c.label, c.s0]), [["네이버 검색광고", "60.00"], ["Meta", "40.00"]]);
  const updated = evaluateAllocation(config, "500000", ["50", "50"]);
  assert.equal(updated.ready, false);
  assert.equal(updated.bounds[0].minUnits, 6000);
  assert.equal(updated.bounds[0].maxUnits, 8000);
  const balanced = balanceAllocation(updated.units, updated.bounds, [false, false]);
  assert.equal(balanced.ok, true);
  assert.ok(balanced.units[0] >= 6000);
});

test("maps English budget shares and accounts for Excel ratio and percent text", () => {
  const rows = [["Channel", "Share", "Max budget"], ["Search", 0.55, 600], ["Social", "45%", 500]];
  const config = importWorkbookBudget(rows, 0, detectMapping(rows[0]), { ...options, budget: "1000" });
  assert.deepEqual(config.channels.map(c => c.s0), ["55.00", "45.00"]);
  assert.equal(evaluateAllocation(config, "1500", ["55", "45"]).ready, false);
});

test("rejects duplicate channels, ambiguous or conflicting inputs and impossible constraints", () => {
  const rows = [["채널", "예산", "비중", "최대비중"], ["검색", 70, "40%", "45%"], ["소셜", 30, "60%", "45%"]];
  const mapping = detectMapping(rows[0]);
  assert.throws(() => importWorkbookBudget(rows, 0, mapping, options), /금액과 비중이 일치하지/);
  assert.throws(() => importWorkbookBudget(rows, 0, { ...mapping, share: undefined }, options), /100% 배분할 수 없습니다/);
  assert.throws(() => importWorkbookBudget([rows[0], rows[1], rows[1]], 0, mapping, options), /중복/);
  assert.deepEqual(detectMapping(["Channel", "Budget", "Spend"]), { channel: 0 });
});

test("uses largest remainders to preserve 100 percent for amount-only imports", () => {
  const rows = [["채널", "예산"], ["A", 1], ["B", 1], ["C", 1]];
  const config = importWorkbookBudget(rows, 0, detectMapping(rows[0]), options);
  assert.deepEqual(config.channels.map(c => c.s0), ["33.34", "33.33", "33.33"]);
  assert.deepEqual(evaluateAllocation(config, "3", config.channels.map(c => c.s0)).amounts, [100n, 100n, 100n]);
});

test("project storage restores imported channel rules and refuses damaged records", async () => {
  const { decodeBudgetProjects } = await import("../lib/budget-projects.ts");
  const rows = [["채널", "예산"], ["검색", 3], ["소셜", 7]];
  const config = { ...importWorkbookBudget(rows, 0, detectMapping(rows[0]), options), datasetId: "excel-" + "a".repeat(64) };
  const state = { version: 1, activeId: config.datasetId, configs: [config] };
  assert.deepEqual(JSON.parse(JSON.stringify(decodeBudgetProjects(JSON.stringify(state)))), JSON.parse(JSON.stringify(state)));
  assert.throws(() => decodeBudgetProjects(JSON.stringify({ ...state, activeId: "missing" })));
});
