import recorded from "@/data/mmm-results.json";

export const results = recorded;
export const fixed = (value: number, digits = 2) => value.toFixed(digits);
export const signed = (value: number, digits = 1) => `${value > 0 ? "+" : ""}${fixed(value, digits)}`;
export const interval = (values: number[]) => `[${values.map(v => fixed(v)).join(", ")}]`;
export type Scenario = (typeof recorded.scenario_models)[number]["scenarios"][number];

export function modelLabel(label: string) {
  return label
    .replace("trend + 운영 경계", "트렌드 결합 · 운영 범위 적용")
    .replace("trend 결합", "트렌드 결합")
    .replace("Bayesian 기본", "기본 베이지안 모델");
}
