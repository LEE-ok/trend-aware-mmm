import Link from "next/link";

const steps = [
  { id: "insights", label: "매체 성과", href: "/insights/" },
  { id: "scenarios", label: "예산 이동 비교", href: "/scenarios/#demo-forecast" },
  { id: "optimization", label: "추천 배분", href: "/optimization/" },
  { id: "reports", label: "예시 보고서", href: "/reports/#demo-budget-report" },
] as const;

export function DemoNavigation({ current }: { current: (typeof steps)[number]["id"] }) {
  return <nav aria-label="Retail Media 예시 화면" className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/70 p-3 print:hidden">
    <span className="mr-1 text-xs font-semibold text-blue-900">Retail Media 예시</span>
    {steps.map(step => <Link key={step.id} href={step.href} aria-current={step.id === current ? "step" : undefined}
      className={`btn ${step.id === current ? "btn-primary" : ""}`}>{step.label}</Link>)}
  </nav>;
}
