# Budget Studio 로컬 구현 기록 — 2026-11-29

## 목적과 범위

연구 결과 중심 Overview를 광고 예산을 편집·비교·저장하는 Budget Simulator로 전환했습니다.
현재 브랜치 feature/nextjs-dashboard, 기준 HEAD 2f47182입니다.
이번 범위는 공통 디자인·내비게이션·Budget Simulator의 로컬 구현 및 검증입니다.
커밋·푸시·병합·Vercel 배포·모델 재학습·Python 백엔드 연결은 수행하지 않았습니다.

## 구현

- / 및 /simulator/에서 동일한 예산 작업 공간을 제공합니다.
- 화이트·슬레이트·블루 사이드바/헤더, 네 가지 예산 KPI, 입력/비교 패널을 구성했습니다.
- 총예산, 채널 비중 및 금액 직접 입력, 키보드 슬라이더, Auto Balance, 비중 잠금을 제공합니다.
- 기존 비중을 같은 총예산에 적용해 사용자 배분과 비교합니다. 채널별 증감액·증감률·%p와 제약 상태를 표시합니다.
- Demo 채널·라벨·통화·기간·기본 예산·비중·경계를 설정 계층에서 관리합니다.
- 계산 및 자동 배분은 가변 채널 수를 지원합니다. 다른 2채널·EUR·4주 설정을 단위 테스트했습니다.
  현재 UI에서 선택 가능한 데이터는 5채널·USD·13주 Retail Media Demo 하나입니다. 통화 환산·임의 기간 모델 평가는 없습니다.
- localStorage에 입력·채널 ID·데이터셋 ID·통화·기간·잠금·자동 배분 설정을 버전 1 형식으로 저장합니다.
- 로컬 저장은 최대 100개이며 저장된 안은 불러온 뒤 갱신할 수 있습니다. 초기화 후 새 안을 작성할 수 있습니다.
- CSV는 UTF-8 BOM·CRLF, 필드 인용, 사용자 문자열 수식 방어를 적용합니다. 사용자 입력과 산술 결과만 포함합니다.
- 신규 최적화·사용자 시나리오 성과 비교·CSV 업로드·모델 효율/반응곡선·보고서 구성은 미구현입니다.
  준비 중 메뉴는 링크로 연결하지 않고 Optimization/Scenario Lab은 Demo 분석임을 표시합니다.

## 동작 계약

1. 비중은 정수 0.01% 단위, 금액은 BigInt 센트로 계산합니다. 기존 최대잔여법을 유지합니다.
2. Auto Balance는 편집 채널 및 잠긴 채널의 비중을 고정합니다.
   자유 채널의 최소 비중을 먼저 확보한 뒤 잔여 비중을 기존 비중에 비례해 배분합니다.
   모두 0이면 균등 배분하고 상한에 닿은 채널은 제외해 반복합니다.
   이미 유효한 100% 배분은 그대로 유지합니다.
3. 잠금·경계를 유지할 수 없는 자동 변경은 적용하지 않고 이유를 표시합니다.
   Auto Balance OFF에서는 사용자가 입력한 비중을 유지하며 미달/초과·경계 위반을 표시합니다.
4. Channel Lock은 비중 잠금입니다. 총예산이 변하면 금액은 변합니다.
   프리셋이 잠긴 비중과 충돌하면 거부합니다. 초기화는 모든 잠금도 해제합니다.
5. Demo 추천안은 문서 비중 합계 99.9%를 보존하고 자동 배분을 OFF로 전환합니다.
   사용자가 명시적으로 100% 보정을 실행한 경우에만 비중을 변경합니다.
6. 직접 입력은 Enter/포커스 이동으로 적용합니다. 채널 금액은 가장 가까운 0.01%로 변환하므로
   표시 금액과 입력 금액의 차이가 생길 수 있습니다. 합계 100%에서 실제 채널 금액 합계는 총예산과 센트까지 일치합니다.
7. 저장/CSV는 유효한 숫자만 허용합니다. 합계/운영 제약 미충족 안은 초안으로 저장·내보내기할 수 있습니다.
   저장 실패·형식 손상·다른 버전은 오류로 알리며 기존 저장 문자열을 덮어쓰지 않습니다.
8. 복원 시 데이터셋·통화·기간·채널 순서와 입력값을 확인합니다.
   자동 배분이 켜진 저장안은 합계와 제약도 충족해야 합니다.
9. 사용자 배분에 기존 Demo 매출·ROAS·확률을 붙이지 않습니다.
   원본 매출 기록이 아닌 예산 비교이며, 비중 경계 통과만으로 외삽 안전성을 보장하지 않습니다.

## 보존 및 이전

- Python 모델·최적화·데이터 처리 코드, 원본 CSV, 기존 분석 JSON/Schema, package-lock, next.config 변경 없음.
- Overview는 메인에서 교체했습니다. 모델 확보 상태·검증 한계는 Help에 이전했습니다.
- EDA는 메뉴에서 제외했지만 /eda/와 Demo 데이터 상세 링크로 유지합니다.
- /scenarios/, /optimization/의 수치·선택 동작을 보존하며 Demo임을 명시했습니다.
- 방법론/공개 권리/수치 불일치 고지는 Help에 유지하고 사용 가이드를 추가했습니다.
- 기존 M2~M4 기록은 이력으로 보존합니다. 데이터 공개 권한은 여전히 미확인입니다.
- 기존 테스트 중 Overview 전용 문구 검사는 Help 및 새 Simulator 계약을 검사하도록 변경했습니다.
  원본 수치·해시·스키마·비밀값·주간 기록 제외 검사는 유지했습니다.

## 변경 파일

수정:
- app/layout.tsx, app/globals.css, app/page.tsx, app/simulator/page.tsx
- app/methodology/page.tsx, app/optimization/page.tsx, app/scenarios/page.tsx
- components/navigation.tsx, components/budget-simulator.tsx
- lib/navigation.ts, lib/simulator.ts
- scripts/test_simulator.mjs, scripts/test_release_readiness.py
- package.json (test 명령), tsconfig.json (Node 직접 TS 테스트를 위한 확장자 import), README.md

추가:
- components/simulator/channel-allocation-row.tsx
- lib/demo-dataset.ts, lib/allocation-balance.ts, lib/scenario-storage.ts, lib/export-csv.ts
- scripts/test_budget_workspace.mjs
- WORKSPACE-UPDATE.md (이 문서)

apps/web/AGENTS.md는 이번 구현 이전의 next dev 실행 시 자동 생성된 파일입니다.
새 패키지는 설치하지 않았고 lockfile은 변경하지 않았습니다.

## 검증 결과

- TypeScript 및 ESLint 경고 0 통과.
- npm run build 정적 빌드 통과, 기존 6개 경로 유지, Windows RSC 별칭 보정 통과.
- Node 기존 15개 + 신규 13개 = 28개 통과.
- 기존 Python 웹 검증 M1 7개 + M2 8개 + M4 7개 = 22개 통과.
- 합계 자동 테스트 50개 통과. Python 모델 학습 테스트는 이번 변경 범위에 없어 실행하지 않았습니다.
- 1,000개 편집 조합에서 자동 배분의 합계·경계·잠금을 검사하고, 최소 1센트부터 최대 예산까지 금액 합계를 대조했습니다.
- Playwright 기능 검사 164개 통과. 비중/금액 입력, 슬라이더, 자동 조정, 잠금, 제약 실패,
  99.9% 원문 보존·명시 보정, 저장·갱신·초안·새로고침 복원·손상 저장소 보호,
  실제 CSV 다운로드, 메뉴·Demo 모델 선택 회귀 검사를 포함합니다.
- 6경로 × 1440/1280/1024/768/390/320px = 36개 화면 조합 모두 HTTP 200,
  본문 h1 하나, 문서 가로 넘침 없음.
- 추가 경계/키보드 검사 6개 통과: 저장 공간 쓰기 실패, 최대 예산 모바일,
  잘못된 총예산, 유효한 배분의 재조정 안정성, 본문 바로가기 포커스와 이동.
- axe-core WCAG 2 A/AA 및 2.1 A/AA: 6경로 × 3폭(1440/390/320)에서 확정 위반 0건.
  차트 등 색 대비의 자동 판정 불가 항목이 남습니다. 전체 WCAG 적합 인증은 아닙니다.
  발견했던 Demo 배지 대비와 본문 링크 구분 문제는 수정하고 재검사했습니다.
- 최종 브라우저 콘솔 오류·경고, pageerror, 실패 네트워크 응답 0건.
- 실제 다운로드한 CSV를 Python csv/Decimal로 독립 검사: 5개 채널, 합계 123.45 USD,
  배분안 이름·잠금·통화·기간 일치.
- React 체크리스트: 파생 결과는 렌더 중 계산, 불필요한 effect 없음,
  localStorage 버전/최소 필드/예외 처리, 서버에서 클라이언트로 예산 설정만 전달,
  라벨·키보드·대체 표·모바일 메뉴 포커스 복원을 확인했습니다.
- git diff --check 통과. 모델/데이터/기존 분석 문서/lockfile/Next 설정 무변경 확인.

로컬 검증 스크립트 및 화면 캡처:
output/playwright/verify-budget-workspace.js, verify-budget-accessibility.js,
budget-1440.png, budget-390.png, budget-320.png, budget-download.csv (Git 제외).

재실행:
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd test

저장소 루트:
.venv/Scripts/python.exe -B apps/web/scripts/test_dashboard_data.py
.venv/Scripts/python.exe -B apps/web/scripts/test_m2_data.py
.venv/Scripts/python.exe -B apps/web/scripts/test_release_readiness.py

## 남은 범위

Budget Optimization의 목표/제약 기반 신규 계산, 사용자 Scenario Lab,
Media Insights 및 데이터 업로드·매핑·검증, Reports와 모델 연동 범위 검토가 후속 작업입니다.
로컬 저장은 동일 출처(호스트·포트) 브라우저에 한정되고 기기 동기화는 없습니다.
공개 권한·Vercel 계정 접근·실제 Linux 배포 검증은 별도로 진행해야 합니다.
