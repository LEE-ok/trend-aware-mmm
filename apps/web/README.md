# Budget Studio · Marketing Budget Simulator

## 현재 서비스 (2026-11-29)

메인은 사용자 예산을 설계하는 Budget Simulator입니다. 현재 데이터는 Retail Media Demo이며
5채널·USD·13주·운영 경계·기본 예산은 `lib/demo-dataset.ts`의 설정입니다.
사용자 예산·비중·채널 금액 입력, 슬라이더, Auto Balance, 비중 잠금,
기존안 비교, Demo 추천안, 로컬 배분안 저장·복원, CSV 다운로드를 제공합니다.

`/`와 `/simulator/`는 같은 도구를 제공합니다. Overview는 메인에서 교체했고,
EDA는 메뉴에서 제외했지만 `/eda/` 및 데이터 상세 링크를 유지했습니다.
Optimization·Scenario Lab은 기존 **Demo 분석 기록**만 제공합니다.
Media Insights·Data Management·Reports는 준비 중으로 표시하며 진입 링크를 제공하지 않습니다.
사용 가이드와 분석·출처·권리 고지는 `/methodology/`로 모았습니다.

Auto Balance는 편집 채널과 잠긴 비중을 고정하고 나머지 채널의 최소 비중을 확보한 뒤,
잔여분을 기존 비중에 비례해 배분합니다. 정수 0.01% 단위에서 합계 100%와 경계를 지킵니다.
잠금은 비중을 고정하며 총예산 변경 시 금액은 달라집니다. 불가능한 변경은 적용하지 않습니다.
Demo 추천안 99.9%는 원문 그대로 불러오며 자동 배분을 끕니다. 명시적인 보정만 사용자안으로 적용합니다.
금액 직접 입력은 0.01% 비중으로 반올림하므로 실제 표시 금액이 입력과 다를 수 있습니다.
금액 산술은 기존 BigInt 센트·최대잔여법을 유지하며 합계 100%에서 센트까지 일치합니다.

배분안은 버전이 있는 localStorage에 최대 100개 저장합니다. 서버 저장·기기 동기화는 없습니다.
저장된 안을 불러온 뒤 저장하면 같은 안을 갱신하고, 초기화는 새 안을 시작합니다.
형식이 손상되거나 다른 버전인 저장소는 덮어쓰지 않고 오류를 표시합니다.
CSV는 UTF-8 BOM·CRLF와 인용 규칙을 사용하며 입력안·제약·기존안 비교만 내보냅니다.

모델 기반 새 매출·ROAS·구간 예측과 신규 최적화는 제공하지 않습니다.
사용자 데이터 업로드·컬럼 매핑·시나리오 비교·보고서 구성은 후속 개발 범위입니다.
Python·기존 분석 JSON·원본 데이터·M2~M4 이력은 보존합니다. 데이터 공개 권한 상태는 변하지 않았습니다.

검증: `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build` 다음 `npm.cmd test`.
기존 Python 웹 검증 3개 스크립트도 유지합니다. 모델 재학습 테스트는 필요하지 않습니다.
이번 구현과 확인 결과는 `WORKSPACE-UPDATE.md`에 기록합니다.

## 이전 구현 기록

M0: 공통 레이아웃과 6개 경로. M1: Overview·EDA 집계. M2: Scenarios·Optimization 문서 결과.
M3: 예산 배분 설계 Simulator. M4: Methodology, 통합 QA와 배포 준비.
웹은 원본 CSV나 모델 파일을 직접 읽지 않습니다.
Node.js 24 LTS 및 npm을 기준으로 합니다. 기존 Python 프로젝트와 독립적으로 실행합니다.

```powershell
cd apps/web
npm.cmd install
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd run dev
```

PowerShell 실행 정책이 npm.ps1을 차단하는 환경에서는 위와 같이 npm.cmd를 사용합니다.

경로: `/`, `/eda/`, `/scenarios/`, `/optimization/`, `/simulator/`, `/methodology/`.
Simulator는 예산 배분 산술 계산·운영 제약 검사만 수행합니다. 모델 예측 기능은 비활성화입니다.
데이터·기능 계약은 `M2.md`, `M3.md`, 배포 전 점검과 QA 결과는 `M4.md`를 참고하세요.

`output: 'export'`로 빌드하며 정적 결과는 `out/`에 생성됩니다.
정적 파일 서버에서 `out/`을 제공하면 별도 Node.js/Python 서버가 필요하지 않습니다.
Vercel 배포 시 Root Directory는 `apps/web`입니다. 이번 단계에서는 배포하지 않습니다.

Windows의 Next.js 정적 export에서 RSC 파일 경로가 중첩되는 알려진 문제를
`scripts/normalize-static-export.mjs`가 빌드 후 보정합니다. 생성된 `out/` 안에만
올바른 파일명 별칭을 추가하며 Linux의 정상 출력에서는 변경하지 않습니다.

폰트는 한국어 시스템 글꼴을 사용하며 외부 폰트·API·DB·로그인을 요구하지 않습니다.

## M1 집계 데이터

기존 Overview에서 이전한 방법론 정보와 EDA는 `data/dashboard-aggregates.json`을 사용합니다. 서버나 외부 API 없이
빌드에 포함되며 원본 CSV를 배포하지 않습니다. 원본의 행별 데이터·날짜별 매출은
포함하지 않고 합계·비중·5수치 분포·상관계수만 내보냅니다. 최소·최대는 허용된
요약통계이며 관측 날짜와 연결하지 않습니다. 집계 공개가 원본 공개 승인을 뜻하지 않습니다.

저장소 루트에서 기존 Python 환경으로 실행합니다. 모델 학습은 하지 않습니다.

```powershell
.venv\Scripts\python.exe -B apps/web/scripts/export_dashboard_data.py
```

변환기는 `data/dashboard.schema.json`을 검증하고 출력 파일을 새로 생성하는 경우에만
저장합니다. 기존 출력이 있으면 중단합니다. 재계산을 검토할 때는 새 경로를 지정하세요.

```powershell
.venv\Scripts\python.exe -B apps/web/scripts/export_dashboard_data.py --output apps/web/.verification/recomputed.json
```

원본 집계는 `csv_computed`, 모델 성능은 `document_recorded`로 구분합니다.
모델 수치는 `docs/bayes-run.md`의 2026-10-12 확정런에서 읽으며 trace를 검증한 값이 아닙니다.
EDA 문서와 금액 ±0.5 USD, 상관계수 ±0.0005, 근사 만 단위 ±500 USD로 36건을 비교합니다.
35건은 일치하며 SEM Q1 서술 1건은 문서 약 365,000 USD와 CSV 355,954.51 USD로
차이가 있습니다. 단순 반올림으로 설명되지 않으며 원인은 미확인입니다. 원본 계산값을
유지하고 웹에 차이를 알립니다. 문서 불일치는 CSV 형식 검증 실패와 구분합니다.
지출 비중은 전체 209주 합계 기준이며 시나리오의 최근 13주 기준 비중과 다릅니다.
원본의 최초 출처·라이선스 확인은 별도 과제입니다. 이번 단계는 배포하지 않습니다.

빌드 후 저장소 루트에서 검증합니다. 기존 jsonschema·NumPy·SciPy를 사용합니다.

```powershell
.venv\Scripts\python.exe -B apps/web/scripts/test_dashboard_data.py
```

검사 범위: 엄격한 JSON 스키마, 원본 해시·기간·분할, 독립 집계·상관계수 대조,
문서 기록, 비밀값·행별 데이터 제외 정책, 정적 결과물의 원본 CSV·주간 관측값 미포함.
