import { DemoNavigation } from "@/components/demo-navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { AnalysisHeading, DataTable, Metric, Panel } from "@/components/analysis-ui";
import { SpendChart } from "@/components/aggregate-charts";
import { RecordedSource } from "@/components/mmm-shared";
import { channelColors } from "@/lib/chart-colors";
import { dashboard, number, percent, periodLabel } from "@/lib/dashboard-data";

export const metadata: Metadata = { title: "매체 성과 분석" };

// S0 estimates from docs/scenario-results.md, 2026-10-12 confirmed trend run.
const marginalRoas = [
  ["다이렉트 메일 (DM)", 11],
  ["소셜 미디어 (SO)", 12],
  ["TV · 전통 영상 (VIDTR)", 136],
  ["디지털 영상 (VIDDIG)", 397],
  ["검색 광고 (SEM)", 36],
];

export default function MediaInsightsPage() {
  const largest = dashboard.channels.reduce((top, channel) => channel.share > top.share ? channel : top);
  return <div className="mx-auto max-w-6xl">
    <AnalysisHeading title="매체 성과 분석">
      과거 광고비가 어떤 채널에 집중됐는지 보고, 기준 배분에서 광고비를 조금 더 늘렸을 때의 모델 추정치를 확인합니다.
    </AnalysisHeading>
    <DemoNavigation current="insights" />
    <Link href="/campaigns/" className="btn mb-5 print:hidden">내 캠페인 성과 분석</Link>

    <div className="mb-7 grid gap-3 sm:grid-cols-3">
      <Metric label="전체 누적 광고비" value={`${number(dashboard.summary.spend_total / 1e6, 2)} 백만 USD`} note={`${dashboard.summary.weeks}주 실측 집계`} />
      <Metric label="지출 비중이 가장 큰 채널" value={percent(largest.share)} note={largest.label} />
      <Metric label="분석에 포함된 채널" value={`${dashboard.channels.length}개`} note="Retail Media 예시" />
    </div>
    <div className="space-y-7">
      <Panel title="채널별 광고비와 비중" note={`${periodLabel} · ${dashboard.summary.weeks}주 실측 집계 · USD`}>
        <SpendChart channels={dashboard.channels} />
        <DataTable
          caption="전체 기간 광고비를 기준으로 한 미디어 믹스"
          numeric={[1, 2, 3]}
          headings={["채널", "누적 광고비 (USD)", "광고비 비중", "미집행 주차"]}
          rows={dashboard.channels.map(channel => [
            <span key={channel.id} className="channel-table-label"><i aria-hidden="true" style={{ backgroundColor: channelColors[channel.id] }} />{channel.label}</span>, `${number(channel.spend.total, 2)} USD`, percent(channel.share), `${channel.zero_weeks}주`,
          ])}
        />
        <Link href="/eda/" className="mt-4 inline-block text-sm font-semibold text-teal-800 underline">매출·광고비 분포와 상관관계 보기</Link>
      </Panel>

      <Panel title="기준 배분의 한계 ROAS" note="Google Trends 결합 MMM · 기준 배분 S0 · 13주 계획">
        <p className="mb-4 text-sm leading-7 text-slate-600">
          한계 ROAS는 기준 배분에서 지출을 소폭 늘릴 때 광고비 1 USD당 예상되는 추가 매출입니다. 지출 수준과 모델 가정에 따라 달라지므로, 실제 집행에서 측정한 ROAS와 직접 비교할 수 없습니다.
        </p>
        <DataTable
          caption="채널별 한계 ROAS · 모델 문서 기록값"
          numeric={[1]}
          headings={["채널", "예상 추가 매출 / 추가 광고비 (배)"]}
          rows={marginalRoas.map(([channel, value]) => [channel, `${value}배`])}
        />
        <p className="mt-4 text-sm leading-7 text-slate-600">
          디지털 영상의 S0 추정치는 높지만, 광고비를 크게 늘린 예시 시나리오 S3_10과 S3_15는 과거 관측 범위를 벗어납니다. 예산 이동을 평가할 때는 시나리오별 매출 추정 범위와 과거 지출 범위 초과 여부도 함께 확인하세요.
        </p>
        <Link href="/scenarios/#demo-forecast" className="mt-3 inline-block text-sm font-semibold text-teal-800 underline">예시 예산 이동 시나리오 보기</Link>
        <details className="mt-4 text-sm text-slate-600">
          <summary className="cursor-pointer">모델 추정치의 출처와 조건</summary>
          <div className="mt-3"><RecordedSource source="docs/scenario-results.md" /></div>
        </details>
      </Panel>
    </div>
  </div>;
}
