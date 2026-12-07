# 예산 최적화 — posterior-mean 탐욕 재배분

`python -m trend_mmm optimize data/raw/data_GIT.csv --summary artifacts/bayes_summary.json --total 16200000 --weeks 13 [--bounds '{...}']`

## 방법

후기평균 반응면 위 탐욕 한계재배분(`optimization/allocate.py`).
총액 고정, 매 스텝 최저 한계ROAS 채널 → 최고 채널로 0.1%p 이동.
한계효율 격차가 2% 이내면 수렴. Hill 포화라 오목성이 보장됨.
기본 경계: 채널별 [0%, 60%]. `--bounds` JSON으로 변경 가능.

## 결과 (총 16.20M, 13주) — 2026-10-05 trace 기준, 아래 확정런 절로 대체됨

- 최적 비중: dm 0.0% / so 4.1% / vidtr 30.8% / viddig 6.2% / sem 58.9%.
- 예상 매출 19.81억. S0(12.98억) 대비 +52.6%. S1_15(16.13억)보다 높음.
- 수렴 498회. 외삽 플래그 없음(전 채널 관측 범위 내).
- 수렴 시 한계ROAS ≈ 61로 균등화.

## 주의

- posterior-mean 점최적. 구간 없음. S0~S4 구간과 직접 비교 금지.
- dm 0%는 모델 결론이지 운영 권고가 아님. 실제 집행은 채널별 최소 집행률
  bound(예: dm ≥ 5%)를 `--bounds`로 강제 후 재계산할 것.
- +52%는 반응면 외삽이 아니라 범위 내 재배분 결과이나, posterior 불확실성
  (dm/so/viddig beta sd 큼)을 고려하면 낙관 편향 가능. trace draws 전체로
  최적 분포를 구하는 것이 다음 단계.

---

# draws 전체 최적 분포 — 2026-10-12 (확정런 trace 기준)

`python -m trend_mmm optimize-draws data/raw/data_GIT.csv --trace <bayes_trace.nc> [--trend data/raw/trends_google.csv] [--bounds '{...}']`

새 샘플링 없이 trace만 사용(numpy, 1분 이내). 총액은 최근 13주 실측 합 16.20M, 80% 구간.
trace는 확정런(4체인, tune 2000, draws 1000 → 4000 draws, `docs/bayes-run.md`).

## 무엇을 구하나

위 점최적은 사후평균 파라미터 한 벌을 반응식에 넣어 구한 값이라 구간이 없다.
draws 전체로 두 가지를 따로 구한다(`optimization/allocate.py: optimize_draws`).

1. **기대최적(pooled)**: 모든 draw의 평균 매출을 최대화하는 배분 1개. 실제 권고안.
   이 배분을 draw마다 평가하면 매출 구간이 나오고, S0~S4 표와 같은 방식(`evaluate`)이라 직접 비교 가능.
2. **draw별 최적(per-draw)**: draw마다 따로 최적화한 배분의 분포.
   "최적 비중 자체가 얼마나 불확실한가"를 보여 준다. 권고안이 아니라 민감도.

S0 대비 증분은 같은 draw끼리 빼서 구한다(paired). 절편·통제·트렌드 항은 배분과 무관해 상쇄되므로,
총매출 구간이 겹쳐도 증분의 구간과 P(증분>0)은 따로 판단할 수 있다.

탐색은 0.1%p 단위 탐욕 이동: 매 스텝 목적함수를 가장 많이 올리는 (주는 채널→받는 채널) 한 쌍을 옮기고,
올릴 수 있는 이동이 없으면 멈춘다. 주간 균등 집행이라 adstock이 닫힌 식
`x·(1-decay^t)/(1-decay)`가 되어 전 draw를 한 번에 계산한다.

## 결과

| 구분 | 기본 | trend 결합 | trend + 경계 |
|---|---|---|---|
| 기대최적 비중 dm/so/vidtr/viddig/sem (%) | 0.2 / 3.7 / 30.8 / 5.9 / 59.4 | 1.2 / 4.4 / 32.0 / 8.5 / 53.9 | 5.1 / 4.1 / 31.1 / 8.2 / 51.4 |
| 기대최적 매출 (억) | 18.20 [15.91, 20.35] | 18.35 [16.07, 20.63] | 18.28 [16.10, 20.50] |
| S0 매출 (억) | 12.97 [11.53, 14.42] | 15.13 [13.71, 16.52] | 15.13 [13.71, 16.52] |
| S0 대비 증분 (억, paired) | +5.23 [3.54, 6.91] | +3.22 [1.42, 4.97] | +3.15 [1.43, 4.86] |
| S0 대비 증분 (%) | +40.4% | +21.3% | +20.8% |
| P(증분 > 0) | 0.9995 | 0.988 | 0.993 |
| 외삽 플래그 | 없음 | **viddig** (주 105,893 > 관측 최대 104,352) | 없음 |

"trend + 경계" = dm ≥ 5%, viddig ≤ 8.3%(관측 최대 주간 지출에 해당), 나머지 [0, 60%].

draw별 최적 비중(평균, 80% 구간, %):

| 채널 | 기본 | trend 결합 |
|---|---|---|
| dm | 0.7 [0.0, 2.2] | 4.2 [0.0, 14.0] |
| so | 4.2 [0.0, 10.6] | 5.0 [0.0, 12.2] |
| vidtr | 33.0 [26.5, 39.2] | 33.4 [21.3, 46.5] |
| viddig | 5.7 [1.2, 9.8] | 8.7 [2.5, 15.1] |
| sem | 56.4 [48.5, 60.0] | 48.7 [29.2, 60.0] |

## 해석

1. 방향은 두 모델에서 일치: dm·so 축소, vidtr 약 31%, sem 50%대. S1(DM→VIDTR)이 가장 좋았던 시나리오 결과와 같은 방향.
2. 크기는 모델에 따라 다르다. trend 결합 시 증분이 +5.23억 → +3.22억으로 줄어든다.
   트렌드가 채널 beta를 흡수하기 때문(`docs/trend-compare.md`). 보고서에는 채택 모델인 trend 쪽 수치를 쓰고 기본 모델은 참고로만 인용.
3. 총매출 구간은 S0와 겹친다(trend: S0 [13.71, 16.52] vs 최적 [16.07, 20.63]). 순위 근거는 총매출 구간이 아니라 paired 증분 구간과 P(증분>0).
4. 최적 비중 자체의 불확실성이 크다. trend 모델에서 sem 최적 비중 80% 구간이 [29.2, 60.0], vidtr [21.3, 46.5].
   "sem 53.9%가 최적"이 아니라 "sem·vidtr 중심, dm·so 축소"까지만 주장.
5. sem 구간 상단 60.0은 경계에 닿은 값. 경계를 풀면 더 올라갈 수 있으나 운영상 상한으로 유지.
6. trend 기대최적은 viddig가 관측 범위를 벗어난다. 인용은 경계 적용안(외삽 없음)으로 한다. 증분 차이는 0.07억으로 작다.
7. 기대최적 하나로 고정하는 비용(draw별 최적 대비 평균 손실)은 기본 0.42억, trend 0.55억, trend+경계 0.44억. 증분에 비해 작다.

## 이전 점최적 수치 정정

- 2026-10-05의 점최적 19.81억, "S0 대비 +52.6%"는 **과대**였다. 당시 `bayes_summary.json`에 gamma(통제·휴일·계절 계수)가
  저장되지 않아 `optimize`가 보조항을 0으로 두고 매출을 계산했고, 그 값을 보조항이 포함된 S0(12.98억)와 비교했다.
- 확정런 요약에는 gamma가 들어 있어 같은 `optimize`가 18.14억(dm 0.0 / so 4.1 / vidtr 30.8 / viddig 6.1 / sem 59.0)을 낸다.
  draws 기대최적 18.20억과 거의 같다. 배분은 처음부터 맞았고 매출 수준만 틀렸던 것.
- 인용할 수치는 위 표의 +40.4%(기본), +21.3%(trend).

## 주의

- "Hill 포화라 오목성이 보장됨"은 alpha ≤ 1일 때만 성립. posterior에서 vidtr·sem의 alpha 평균이 1을 넘어
  (기본 1.24·1.34, trend 1.09·1.19) 저지출 구간은 S자(볼록)다. 따라서 탐욕 탐색 결과는 국소 최적일 수 있다.
  2026-10-05 trace에서는 무작위 가능 배분 3,000개 중 기대최적보다 목적함수가 큰 배분이 0개였다.
  2026-12-07 재샘플링 trace 점검에서도 0개(아래 `check-optimum` 절).
- 기대최적은 평균 매출 기준(위험중립). 하방 분위수 기준은 아래 `--objective quantile` 절.
- 균등 주배분, 이월 0에서 시작, 보조변수 최근 13주 평균 고정. S0~S4와 동일 가정.
- trend 수준은 mean(최근 13주 평균) 가정. 증분은 paired라 트렌드 수준과 무관하지만 매출 절대값은 수준에 좌우된다.

---

# 국소최적 점검 / 하방 위험 기준 최적화

두 기능 모두 trace만 쓰고 모델을 다시 학습하지 않는다. 아래 결과는 2026-12-07 재샘플링 trace 기준이며 보고서 수치(10-12 확정런)는 바꾸지 않는다.

## 국소최적 점검 (`check-optimum`)

`optimize_draws`(pooled) 결과를 경계(`--bounds`) 안의 무작위 가능 배분 N개와 같은 목적함수로 비교한다
(`optimization/allocate.py: random_check`). 무작위 배분은 `lo + (1 - Σlo)·Dirichlet(1)`에서 뽑고 상한을 넘으면 버린다.
출력: 더 나은 배분 개수(`n_better`), 최대 개선폭(`max_improvement`, `max_improvement_pct`), 시드, 가장 좋은 무작위 배분.

```bash
python -m trend_mmm check-optimum data/raw/data_GIT.csv --trace <final_base>/bayes_trace.nc --n 3000 --seed 0 --out artifacts/optimum_check.json
python -m trend_mmm check-optimum data/raw/data_GIT.csv --trace <final_trend>/bayes_trace.nc --trend data/raw/trends_google.csv --bounds '{"mdsp_dm":[0.05,0.6],"mdsp_so":[0,0.6],"mdsp_vidtr":[0,0.6],"mdsp_viddig":[0,0.083],"mdsp_sem":[0,0.6]}' --n 3000 --seed 0 --out artifacts/optimum_check_trend_bounded.json
```

`<final_base>`, `<final_trend>`는 확정런 trace 폴더(`docs/bayes-run.md`: `%TEMP%/opencode/final_base`, `final_trend`). 같은 폴더의 `bayes_summary.json`에서 ec50을 읽는다.

| 구분 | n | seed | 더 나은 배분 | 최대 개선폭 |
|---|---|---|---|---|
| 기본 | 3000 | 0 | 0 | -1.33% (가장 좋은 무작위 배분도 기대최적보다 낮음) |
| trend + 경계 | 3000 | 0 | 0 | -0.45% |
| trend + 경계, 10% 분위 기준 | 3000 | 0 | 0 | -0.32% |

결과는 2026-12-07 재샘플링 trace 기준(아래 "재샘플링 결과" 절). 금액 단위 억 USD, 13주 합.

`n_better = 0`이면 무작위 탐색으로는 더 나은 배분이 없다는 뜻(전역최적의 증명은 아님).
0보다 크면 `best_random_shares`를 출발점으로 다시 보거나 multi-start가 필요하다.

## 하방 위험 기준 (`optimize-draws --objective quantile`)

기본(`--objective mean`)은 draw 평균 매출 최대화로 기존과 같다. `--objective quantile --q 0.1`은 draw별 총매출
(절편·보조항 포함)의 q분위수를 최대화한다. q=0.1이면 80% 구간 하단을 최대한 끌어올리는 배분.
결과 JSON에 `objective`(`{"type": "quantile", "q": 0.1, "value": ...}`)가 기록되고, `value`는 `sales_interval[0]`과 같다.

```bash
python -m trend_mmm optimize-draws data/raw/data_GIT.csv --trace <final_trend>/bayes_trace.nc --trend data/raw/trends_google.csv --bounds '{"mdsp_dm":[0.05,0.6],"mdsp_so":[0,0.6],"mdsp_vidtr":[0,0.6],"mdsp_viddig":[0,0.083],"mdsp_sem":[0,0.6]}' --objective quantile --q 0.1 --out artifacts/optimum_draws_trend_bounded_q10.json
python -m trend_mmm check-optimum data/raw/data_GIT.csv --trace <final_trend>/bayes_trace.nc --trend data/raw/trends_google.csv --bounds '{"mdsp_dm":[0.05,0.6],"mdsp_so":[0,0.6],"mdsp_vidtr":[0,0.6],"mdsp_viddig":[0,0.083],"mdsp_sem":[0,0.6]}' --objective quantile --q 0.1 --out artifacts/optimum_check_trend_bounded_q10.json
```

| 구분 (trend + 경계) | 비중 dm/so/vidtr/viddig/sem (%) | 매출 평균 | 매출 10% 분위 | S0 대비 증분 (paired) |
|---|---|---|---|---|
| 평균 기준 (10-12 확정런, 보고서 수치) | 5.1 / 4.1 / 31.1 / 8.2 / 51.4 | 18.28 | 16.10 | +3.15 [1.43, 4.86] |
| 평균 기준 (12-07 재샘플링) | 5.1 / 4.0 / 29.1 / 7.8 / 53.9 | 18.09 | 15.96 | +3.19 [1.49, 4.83] |
| 10% 분위 기준 (12-07 재샘플링) | 5.1 / 5.6 / 27.7 / 6.9 / 54.6 | 18.06 | 16.03 | +3.17 [1.58, 4.72] |

- 분위수는 채널별로 더해지지 않아 (받는 채널, 주는 채널) 쌍마다 draw별 총매출을 계산한 뒤 분위수를 잡는다(4000 draws에서도 수 초~수십 초).
- 분위수 목적함수는 매끄럽지 않아(어느 draw가 분위에 걸리는지가 바뀜) 균등 배분에서 출발한 탐욕 탐색은 일찍 멈춘다.
  12-07 첫 실행에서 10% 분위가 15.91억으로 평균 기준 최적(15.96억)보다 낮게 나와, 평균 기준 최적에서 출발하도록 고쳤다
  (평균 기준 최적보다 나빠질 수 없음). 수정 후 16.03억, 무작위 3,000개 중 더 나은 배분 0개. per-draw 최적은 draw 하나라 목적과 무관(평균 기준 그대로).
- 보고서 권고는 평균 기준 유지. 분위 기준은 "위험회피 시 배분이 얼마나 달라지나"의 민감도로만 인용.

## 재샘플링 결과 — 2026-12-07

보고서 확정런(2026-10-12) trace는 로컬 temp에만 있어, 같은 설정(`--draws 1000 --tune 2000 --chains 4`, `docs/bayes-run.md`)으로
새로 샘플링한 trace로 위 점검을 실행했다. trend 시계열도 Google Trends에서 다시 받은 값이다(요청마다 값이 조금씩 다름, `docs/trends.md`).
수렴: max R-hat 기본 1.004 / trend 1.003.

| 구분 | 기대최적 비중 dm/so/vidtr/viddig/sem (%) | 매출 (억) | S0 대비 증분 (억, paired) | 증분 % | P(증분>0) | 외삽 |
|---|---|---|---|---|---|---|
| 기본 | 0.2 / 3.7 / 30.6 / 6.0 / 59.5 | 18.23 [15.91, 20.50] | +5.24 [3.48, 6.97] | +40.4% | 0.998 | 없음 |
| trend 결합 | 0.9 / 4.3 / 30.0 / 8.1 / 56.7 | 18.17 [15.98, 20.41] | +3.28 [1.53, 4.99] | +22.0% | 0.988 | 없음 |
| trend + 경계 | 5.1 / 4.0 / 29.1 / 7.8 / 53.9 | 18.09 [15.96, 20.27] | +3.19 [1.49, 4.83] | +21.4% | 0.993 | 없음 |
| trend + 경계, 10% 분위 기준 | 5.1 / 5.6 / 27.7 / 6.9 / 54.6 | 18.06 [16.03, 20.18] | +3.17 [1.58, 4.72] | +21.3% | 0.995 | 없음 |

S0 매출: 기본 12.98 [11.54, 14.41], trend 14.89 [13.43, 16.32]. 기대최적 고정 비용(draw별 최적 대비 평균 손실): 기본 0.43, trend 0.50, trend+경계 0.42, 10% 분위 0.44.

보고서(10-12 확정런) 대비:
- 기본 모델은 사실상 같다(증분 +5.23 → +5.24, 비중 차이 0.5%p 이내).
- trend 증분 +3.22 → +3.28, trend+경계 +3.15 → +3.19. P(증분>0) 0.988·0.993으로 같다. 방향(dm·so 축소, vidtr 약 30%, sem 50%대) 동일.
- trend 기대최적의 viddig 외삽 플래그가 이번에는 없다(8.5% → 8.1%). 경계 적용안 인용 방침은 그대로.
- 10% 분위 기준은 평균 기준과 거의 같은 배분(so +1.6%p, vidtr -1.4%p)이고 증분 차이 -0.02억. 위험회피로 봐도 권고 배분은 바뀌지 않는다.

결론: 보고서 수치는 10-12 확정런 값을 그대로 쓴다. 이번 재샘플링은 (1) 탐욕 탐색이 국소최적이 아니라는 점,
(2) 하방 위험 기준으로도 권고가 같다는 점의 근거로만 인용한다.
