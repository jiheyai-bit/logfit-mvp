# Verification results

## 2026-12-06 (KST) — LogFit 2.0 b34: 실패 방지 안전장치 검증

라이브 검증은 가상 날짜·가상 입력만 사용했고, 생성된 테스트 데이터는 검증 직후 서버에서 제거해 원상복구했다. 동기화 토큰, API 키, 개인 기록 내용은 이 문서와 수집 과정 어디에도 노출하지 않았다 (응답 로그는 건수 집계만 기록).

### 재현 가능한 정적 검사 (저장소 루트에서)

```bash
node --test tests/
```

| 검사 | 기대 | 실제 | 결과 |
|---|---|---|---|
| 전체 회귀 테스트 | 모두 통과 | `tests 47 / pass 47 / fail 0` | PASS |
| 안전장치 테스트 `tests/logfit-safeguards.test.js` | 4개 통과 | 4 PASS | PASS |

`logfit-safeguards.test.js`는 배포된 `index.html`의 스크립트 블록을 그대로 추출해 Node vm에서 실행하므로, 아래 안전장치가 실제 출하 코드에서 성립함을 검사한다:

1. **"할게"(계획 의사)만으로 완료 기록이 저장되지 않는다** — 계획은 `scheduled`로만 등록되고 기록 0건, 명시적 `completePlan` 후에만 기록 1건 생성.
2. **제안 응답 저장 경로** — 그대로(keep) → 계획 등록, 쉬기(rest) → 휴식 기록.
3. **못 했어요(skip)** — `skipped` 처리되어 대기 목록에서 제외되고 완료로 저장되지 않음.
4. **삭제·복원·수정이 `updated_at`을 남김** — 기기 간 "나중 수정 승리" 병합(b33)의 전제.

### 라이브 검증 (https://logfit.jiheylab.com, b34 = `ecd149e`)

| 검사 | 방법 | 실제 | 결과 |
|---|---|---|---|
| 배포 버전 일치 | `GET /version.txt` vs git | `ecd149e` (앱 코드 최신 커밋과 일치; 이후 커밋은 문서만 변경) | PASS |
| 상태 확인 | `GET /api/health` | `{"ok":true}` | PASS |
| **당일 시간 제약 → 대안 변경** | `POST /api/agent/suggest` (가상 날짜 2026‑12‑20, `constraint_min: 20`) | `duration_min: 20` (제약 이내), `constraint_min: 20` 에코, `reason_line`: "오늘은 운동할 시간이 20분뿐이라 짧고 효율적인 전신 근력 서킷으로 골랐어요" | PASS |
| **중복 응답 멱등** | `POST /api/suggest/respond`를 같은 가상 날짜(2026‑01‑01)로 2회(keep → short) | 해당 날짜 항목 정확히 1건, 마지막 선택(short)만 유지, 전체 로그 날짜 중복 0건 | PASS |
| 검증 데이터 원상복구 | 가상 응답 항목·가상 날짜 제안 캐시 제거 | 응답 로그가 검증 전 상태로 복원됨 | PASS |

**응답 후 후속 알림 없음(설계 검증)**: 저녁 21:30 확인 푸시(`worker/src/index.js`의 `eveningCheck`)는 당일 `status === 'scheduled'`인 계획이 있을 때만 발송된다. "쉬래요" 응답은 휴식 기록만 만들고 계획을 만들지 않으므로 저녁 푸시가 가지 않고, "그대로/짧게"로 등록한 계획도 완료·skip 처리하면 발송 대상에서 빠진다. LLM을 쓰지 않는 결정적 로직이다.

---

## 2026-10-23 (KST) — 초기 로컬 데모 마일스톤 (이력 보존)

Date: 2026-10-23 (KST)

All data below is synthetic. The browser run used a fixed synthetic sentence and a cleared local storage area; no personal records, secrets, tokens, or API keys were used.

## Static checks

| Check | Expected | Actual | Result |
|---|---|---|---|
| Embedded JavaScript syntax extraction with `new Function` | No syntax error | `PASS index.html embedded JavaScript syntax` | PASS |
| `node tests/task2.test.js` | Existing dashboard/persistence checks pass | 8 PASS lines, exit code 0 | PASS |
| `node tests/task3.test.js` | Synthetic Task 3 checks pass | 6 PASS lines plus completion line, exit code 0 | PASS |
| `git diff --check` | No whitespace errors | Exit code 0 | PASS |
| Local asset scan | No required external local file dependency | `index.html` is self-contained; no local asset references | PASS |

## Browser evidence

Browser: local `index.html`, desktop viewport 1280x577 and narrow viewport 390x844. Durable verbatim harness output and DOM assertions are stored under [`docs/evidence/`](evidence/). No local absolute path is used as evidence.

### Run 1 — core complex sentence

- **Input:** `아침 샐러드, 점심 김치찌개, 저녁 요가 40분`
- **Expected:** 3 independent review records: breakfast meal, lunch meal, and a 40-minute exercise; every record keeps the same `raw_text`; IDs are unique; no invented meal period; after confirmation, dashboard shows 2 meals, 40 minutes, and completed exercise.
- **Actual:** Review contained `cards: 3`, dates were all `2026-10-23`, duration inputs were `["40"]`. After confirmation, storage contained 3 records with types `meal, meal, exercise`, meal periods `아침, 점심, ""`, exercise duration `40`, identical original sentence, and distinct IDs. Dashboard DOM read `mealCount: "2"`, `minutes: "40분"`, `status: "운동 완료"`.
- **Result:** PASS

### Run 2 — refresh persistence and responsive layout

- **Input:** Refresh after Run 1, then return to the LogFit page and resize to 390x844.
- **Expected:** Three confirmed records and their 2-meal/40-minute summary remain after refresh; the LogFit layout remains usable at desktop and narrow viewport widths.
- **Actual:** After refresh, DOM read `stored: 3`, `mealCount: "2"`, `minutes: "40분"`, `status: "운동 완료"`. At 390x844, the hero, input, full-width confirm button, and summary panel were visible without horizontal clipping in the captured viewport.
- **Result:** PASS

### Run 3 — deterministic parser/date/state/weekly synthetic checks

- **Input:** `tests/fixtures/task3-fixtures.json`, reference time `2026-10-23T03:00:00.000Z` (KST date `2026-10-23`), plus the seven synthetic records dated `2026-10-19` through `2026-10-24`.
- **Expected:** Core sentence splits into 3 records; `어제` resolves to `2026-10-22`; explicit `2026년 10월 20일` resolves exactly; unclear weekend date remains uncertain; rest/planned/no-record/uncertain/completed-without-duration states stay distinct; weekly totals exclude planned time and count missing duration separately; localStorage reload matches saved records.
- **Actual:** `node tests/task3.test.js` emitted PASS for all 6 checks: complex sentence (including null meal durations), KST dates, state distinctions, same-day exercise-plus-rest preservation, seven-day aggregation, and persistence. Aggregate assertions were 3 completed exercise records, 70 completed minutes, 1 meal, 1 missing exercise duration, and 2 unrecorded days in the fixed 7-day window. Exit code was 0.
- **Result:** PASS

## Review focus coverage

- **Core complex sentence:** verified in browser and synthetic test.
- **Date handling:** KST default date, relative yesterday, explicit date, and unclear date are covered; unclear dates are not guessed.
- **Exercise/rest states:** completed exercise, rest, planned exercise, uncertain completion, no record, and completed exercise without duration are covered.
- **Weekly aggregation:** aggregation uses `record_date`; planned time is excluded; missing duration is counted separately.
- **Refresh persistence:** confirmed records and dashboard metrics survived browser refresh through `localStorage`.
- **Reload/layout:** LogFit reload persistence and desktop/narrow layout were browser-checked. Claims about Platen behavior, typing, Hangul composition, lamps, auto-typing, reset, or sound are unsupported by this independent repository and are intentionally not made.

## Final review fix round

- **Input:** `오늘 점심은 김치찌개를 먹고 저녁에 요가 40분 했어.`
- **Expected:** 2 records (점심 meal and 40-minute 요가 exercise), both preserving the exact input as `raw_text`; the meal period is `점심`.
- **Actual:** `node tests/task3.test.js` passed the regression assertion for 2 records, `점심`, `김치찌개`, `요가`, and `40` minutes.
- **Input:** `오늘 운동했어`
- **Expected:** one completed exercise record used for detection, with no named exercise type.
- **Actual:** regression assertion passed with `exercise_type: null`.
- **Result:** PASS

All final-review checks also passed: `node tests/task2.test.js`, embedded JavaScript syntax validation, and `git diff --check`.
## Reproduction notes

1. Open `index.html` directly.
2. Clear local storage for the file origin before a fresh browser run.
3. Repeat Run 1 and inspect the confirmation cards before saving.
4. Refresh and inspect the dashboard metrics.
5. Run `node tests/task2.test.js && node tests/task3.test.js` from the repository root.
6. Do not commit exported CSV files or real user data; `.gitignore` excludes generated CSV/log files.
7. Read the durable evidence files under `docs/evidence/`; each contains verbatim harness output or exact DOM assertions from the corresponding run.
