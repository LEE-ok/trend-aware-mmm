import type { Metadata } from "next";
import { DashboardNavigation } from "@/components/navigation";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Budget Simulator | Budget Studio", template: "%s | Budget Studio" },
  description: "광고 채널별 예산을 설계하고 배분 전략을 비교하는 마케팅 예산 작업 공간",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        <a href="#main-content" className="skip-link">본문 바로가기</a>
        <DashboardNavigation />
        <main id="main-content" tabIndex={-1} className="workspace-main">{children}</main>
      </body>
    </html>
  );
}
