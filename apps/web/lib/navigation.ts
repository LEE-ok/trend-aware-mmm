export const navigation = [
  { href: "/", label: "작업실 홈", english: "시작", description: "내 파일로 시작하거나 예시를 체험합니다.", icon: "home", available: true },
  { href: "/simulator", label: "광고 예산 설계", english: "예산 설계", description: "예산 배분을 설계하고 비교합니다.", icon: "sliders", available: true },
  { href: "/optimization", label: "예산 최적화", english: "예시 분석", description: "예시의 기존 추천 배분을 확인합니다.", icon: "spark", available: true },
  { href: "/scenarios", label: "광고 예산안 비교", english: "예산안 비교", description: "두 예산안의 총예산과 채널별 지출 변화를 확인합니다.", icon: "layers", available: true },
  { href: "/insights", label: "매체 성과 분석", english: "예시 분석", description: "채널별 지출 비중과 한계 ROAS를 살펴봅니다.", icon: "chart", available: true },
  { href: "/data", label: "데이터 관리", english: "데이터 가져오기", description: "엑셀 예산 기준을 가져옵니다.", icon: "data", available: true },
  { href: "/reports", label: "보고서", english: "예시 분석", description: "예시 추천 배분과 예상 매출을 공유합니다.", icon: "report", available: true },
  { href: "/campaigns", label: "내 캠페인 분석", english: "집행 데이터", description: "내 캠페인의 CPC·CPR·ROAS를 확인합니다.", icon: "chart", available: true },
  { href: "/methodology", label: "사용 가이드 및 모델 정보", english: "가이드", description: "사용법과 모델 정보를 확인합니다.", icon: "help", available: true },
] as const;
export type PagePath = (typeof navigation)[number]["href"] | "/simulator" | "/eda" | "/campaigns";
export function getPage(path: string) {
  const normalized = path === "/" ? path : path.replace(/\/$/, "");
  if (normalized === "/eda") return { href: "/eda", label: "예시 데이터 상세", english: "데이터", description: "예시 데이터의 분포와 집계를 확인합니다." };
  return navigation.find(page => page.href === normalized);
}
