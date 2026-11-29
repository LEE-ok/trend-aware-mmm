export const navigation = [
  { href: "/", label: "Budget Simulator", english: "예산 설계", description: "예산 배분을 설계하고 비교합니다.", icon: "sliders", available: true },
  { href: "/optimization", label: "Budget Optimization", english: "Demo 분석", description: "Demo의 기존 추천 배분을 확인합니다.", icon: "spark", available: true },
  { href: "/scenarios", label: "Scenario Lab", english: "Demo 분석", description: "Demo 시나리오를 비교합니다.", icon: "layers", available: true },
  { href: "/insights", label: "Media Insights", english: "준비 중", description: "채널별 효율을 살펴봅니다.", icon: "chart", available: false },
  { href: "/data", label: "Data Management", english: "준비 중", description: "데이터셋을 관리합니다.", icon: "data", available: false },
  { href: "/reports", label: "Reports", english: "준비 중", description: "보고서를 구성합니다.", icon: "report", available: false },
  { href: "/methodology", label: "Help & Model Info", english: "가이드", description: "사용법과 모델 정보를 확인합니다.", icon: "help", available: true },
] as const;
export type PagePath = (typeof navigation)[number]["href"] | "/simulator" | "/eda";
export function getPage(path: string) {
  const normalized = path === "/" ? path : path.replace(/\/$/, "");
  if (normalized === "/simulator") return navigation[0];
  if (normalized === "/eda") return { href: "/eda", label: "Demo 데이터 상세", english: "데이터", description: "Demo 데이터의 분포와 집계를 확인합니다." };
  return navigation.find(page => page.href === normalized);
}
