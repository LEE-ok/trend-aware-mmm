import Link from "next/link";
import { AnalysisHeading } from "@/components/analysis-ui";

export default function NotFound() {
  return <>
    <AnalysisHeading title="페이지를 찾을 수 없습니다">주소를 확인하거나 광고 예산 설계 화면으로 돌아가세요.</AnalysisHeading>
    <Link href="/" className="btn btn-primary">광고 예산 설계로 돌아가기</Link>
  </>;
}
