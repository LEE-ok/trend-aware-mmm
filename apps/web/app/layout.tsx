import type { Metadata } from "next";
import { WorkspaceSessionGate } from "@/components/workspace-session";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "광고 예산 설계 | 마케팅 예산 작업실", template: "%s | 마케팅 예산 작업실" },
  description: "광고 채널별 예산을 설계하고 배분 전략을 비교하는 마케팅 예산 작업 공간",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        <WorkspaceSessionGate>{children}</WorkspaceSessionGate>
      </body>
    </html>
  );
}
