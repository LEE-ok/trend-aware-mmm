import type { Metadata } from "next";
import { AnalysisHeading } from "@/components/analysis-ui";
import { CampaignWorkspace } from "@/components/campaign-workspace";

export const metadata: Metadata = { title: "내 캠페인 분석" };

export default function CampaignsPage() {
  return <article className="mx-auto max-w-6xl">
    <AnalysisHeading title="내 캠페인 분석">
      실제 집행 데이터를 저장하고, 같은 기간의 CPC·CPR·ROAS를 채널별로 비교하세요.
    </AnalysisHeading>
    <CampaignWorkspace />
  </article>;
}
