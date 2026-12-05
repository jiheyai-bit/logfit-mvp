# AGENT_LOG

## 2026-10-23 — LogFit MVP Task 1

### 작업 범위

- 작업 폴더: 개인 LogFit 저장소
- 작업 브랜치: `feat/logfit-mvp-core`
- 공동 프로젝트는 작업 대상에서 제외했다.
- GitHub 저장소 생성, 공개 설정, 원격 추가, push, PR은 실행하지 않았다.

### 사람의 지시와 확인

- 개인 프로젝트를 공동 프로젝트와 분리하고 `~/logfit-mvp`에서만 작업하도록 지시받았다.
- `main` 브랜치를 개인 프로젝트의 기준 브랜치로 설정하고, 구현은 기능 브랜치에서 진행하도록 확인했다.
- 현재 오류와 수정 과정을 9주차 평가용 에이전트 작업 기록에 남기도록 요청받았다.

### 에이전트 작업

1. LogFit 설계 문서와 구현 계획을 개인 프로젝트로 복사했다.
2. 개인 LogFit 저장소에서 경로와 기존 Git 저장소 여부를 확인한 뒤 Git을 초기화했다.
3. 설계 문서와 구현 계획을 기준 커밋으로 기록했다.
4. Subagent-driven 방식으로 Task 1의 데이터 모델, KST 날짜 처리, 자연어 파싱, 상태·집계를 구현했다.

### 발견한 오류와 수정 과정

#### 오류 1: 원본 문장 보존 실패

- 발견 경로: Task 1 독립 리뷰
- 문제: 파서가 입력 문장을 `trim()`한 뒤 `rawText`와 각 기록의 `raw_text`에 사용해, 사용자가 입력한 앞뒤 공백이 사라졌다.
- 영향: 원본 문장 보존 규칙을 위반하고, 나중에 사람이 원문과 추출 결과를 비교하기 어려웠다.
- 수정: 원본 문자열은 그대로 별도 보관하고, 파싱에만 정리된 문자열을 사용하도록 변경했다.
- 수정 커밋: `31ac786c70bba1333727ec3cfb92f83b4d75e068`
- 검증: 원본 앞뒤 공백 보존 확인, JavaScript 문법 검사 통과, 기존 행동 검사 통과.

#### 오류 2: 불확실한 완료 상태 미처리

- 발견 경로: Task 1 독립 리뷰
- 문제: `운동했는지 모르겠어`, `모르겠`, `기억 안`, `아마`와 같은 표현도 완료 운동으로 분류될 수 있었다.
- 영향: 확인되지 않은 활동이 운동 횟수와 피드백에 잘못 포함될 수 있었다.
- 수정: 불확실성 표현을 감지하면 `completion: "uncertain"`으로 분류하고 완료 집계에서 제외하도록 변경했다.
- 검증: 불확실한 식사·운동·휴식의 직접 분류 및 집계 제외 확인.

#### 오류 3: 혼합 문장에서 불확실성 범위가 너무 넓음

- 발견 경로: 수정 후 독립 재검토
- 문제: `아침 밥 먹었어, 운동 했는지 모르`처럼 확정 기록과 불확실 기록이 한 문장에 섞이면, 공유된 `raw_text` 전체에서 불확실성 표현을 찾아 식사까지 불확실하게 만들었다.
- 영향: 확정된 식사 기록이 식사 건수에서 빠졌다.
- 수정: 불확실성 판단 대상을 전체 원문이 아니라 각 기록의 source fragment로 좁혔다.
- 수정 커밋: `fa6e02ebb1d9c94ccd89f0b9f658a8d5dda0fd7e`
- 검증: 같은 입력에서 식사는 `completed`, 운동은 `uncertain`, 식사 건수는 1건, 운동 건수는 0건으로 확인했다.

### 결과

- Task 1 최종 독립 재검토: 두 오류 해결 확인, 새 Critical/Important 문제 없음.
- JavaScript 문법 검사: 통과.
- 행동 검사: 통과.
- `git diff --check`: 통과.
- 현재 진행 중인 다음 작업: Task 2 대시보드·확인/수정·LocalStorage·CSV.

## 2026-10-23 — LogFit MVP Task 3

### 작업 범위

- 합성 fixture와 재현 가능한 Node 검사를 추가했다.
- README, MIT LICENSE, `.gitignore`, `.env.example`, 브라우저 검증 결과 문서를 추가했다.
- 공동 프로젝트는 수정하지 않았고, 원격·push·PR은 실행하지 않았다.

### 검증 결과

- `node tests/task2.test.js`: 8개 PASS.
- `node tests/task3.test.js`: 복합 문장, KST 날짜, 상태, 같은 날 운동+휴식 보존, 주간 집계, localStorage 지속성 6개 PASS.
- `index.html` 내장 JavaScript 문법 검사와 `git diff --check`: PASS.
- 브라우저에서 복합 문장 저장, LogFit 새로고침 지속성, 390px 좁은 화면을 확인했다. Platen 동작은 이 독립 저장소의 검증 범위가 아니므로 주장하지 않는다.
- 상세 입력·기대·실제·결과는 `docs/verification-results.md`에 기록했다.

### Task 3 review fix round 1

- `docs/evidence/`에 브라우저 harness의 verbatim DOM assertion과 Node 출력의 durable 사본을 추가했다.
- 복합 문장의 두 식사에 `duration_min: null`을 명시적으로 검증했다.
- 같은 날 완료 운동과 휴식 fixture를 추가하고 대표 상태, 운동 횟수·분, 휴식 보존을 검증했다.
- 임시 screenshot 경로와 Platen 회귀 주장을 제거하고 LogFit reload/layout 검증으로 범위를 바로잡았다.

## 2026-10-23 — Final review fix round

### 발견한 오류와 수정

- `오늘 점심은 김치찌개를 먹고 저녁에 요가 40분 했어.`에서 `먹고` 뒤의 저녁 절이 분리되지 않아 점심 식사 기록이 누락됐다. 날짜 접두사 때문에 식사 시간대도 인식되지 않았다.
- 식사 시간대 절 사이의 `먹고` 경계를 독립 기록 분리 규칙에 추가하고, `오늘`·상대 날짜 접두사를 포함한 식사 시간대 매칭을 지원했다. 원문 `raw_text`는 기존처럼 입력 문자열 전체를 유지한다.
- 일반 표현 `운동`은 운동 감지에 사용하되 구체적인 운동 종류가 없으면 `exercise_type: null`로 저장하도록 수정했다.

### 검증

- 회귀 테스트 2건을 `tests/task3.test.js`에 추가했다.
- `node tests/task3.test.js`, `node tests/task2.test.js`, 내장 JavaScript 문법 검사, `git diff --check`를 모두 통과했다.

## 2026-10-27 — 월·일 날짜 입력 회귀 수정

### 발견한 오류와 수정

- `10월 21일 PT근력운동 1시간 30분, 조깅 30분 했어` 입력에서 연도 없는 `10월 21일`을 날짜 해석기가 인식하지 못해 입력일인 `2026-10-27`로 표시됐다.
- KST 현재 연도를 사용해 `M월 D일` 형식을 `YYYY-MM-DD`로 해석하도록 `resolveLogFitDate()`에 규칙을 추가했다.
- 두 독립 운동 기록 모두 저장 전 확인 카드에 `2026-10-21`이 표시되는지 회귀 테스트와 브라우저로 확인했다.

### 검증

- 회귀 테스트: `node tests/task3.test.js` — PASS.
- 기존 Task 2 테스트: `node tests/task2.test.js` — PASS.
- 내장 JavaScript 문법 검사와 `git diff --check` — PASS.
- 브라우저 확인: 두 카드 모두 날짜 `2026-10-21` 표시.

### 별도 확인 사항

- 같은 입력의 `1시간 30분`은 현재 파서가 첫 단위인 60분으로 추출한다. 이번 작업은 날짜 오류만 수정했으며, 복합 운동 시간 해석은 별도 작업으로 남겼다.

## 2026-10-27 — 복합 운동 시간 분리·합산 수정

### 발견한 오류와 수정

- `10월 21일 PT근력운동 1시간 30분, 조깅 30분 했어`에서 첫 운동 시간이 `60분`으로만 추출됐다.
- 시간 정규식을 `시간+분` 조합까지 읽도록 변경해 `1시간 30분`을 `90분`으로 변환했다.
- 쉼표로 분리된 근력운동과 조깅은 각각 독립 운동 기록으로 유지했다.

### 검증

- `node tests/task3.test.js` — 전체 PASS.
- `node tests/task2.test.js` — 전체 PASS.
- 내장 JavaScript 문법 검사와 `git diff --check` — PASS.
- 브라우저 확인 결과:
  - PT근력운동: `2026-10-21`, `90분`
  - 조깅: `2026-10-21`, `30분`

## 2026-11-04 — LogFit 2.0 날씨 제안·Telegram 준비

### 작업 범위

- 작업 브랜치: `feat/logfit-2-agent`
- 기존 `index.html` MVP의 자연어 기록·일간·주간 집계 흐름은 유지했다.
- 미래 운동 계획을 완료 운동과 분리하고, 시간이 없는 표현은 임의 확정하지 않도록 계획 확인 UI를 추가했다.
- 명시적 운동 시간, `schedule_id`, `planned_start_at`, `reminder_at`, `timezone`, `cron_job_id`, `notification_status` 구조를 추가했다.
- Open-Meteo 기반 서울 기본 위치의 러닝 날씨 제안과 API 실패 fallback을 추가했다.
- 로컬 브리지와 승인 가드 Telegram Cron 등록 스크립트를 추가했다.
- 실제 Telegram Cron 생성·메시지 발송은 사용자 승인 전 실행하지 않았다.

### 검증

- `node tests/logfit2.test.js`: 6개 PASS.
- `node tests/logfit2-bridge.test.js`: PASS.
- `node tests/task2.test.js`: 8개 PASS.
- `node tests/task3.test.js`: 전체 PASS.
- 내장 JavaScript 문법 검사와 `git diff --check`: PASS.
- 브라우저에서 `오늘 저녁에 요가할 거야` 입력 시 시각 확인 필요 상태 표시 확인.
- 브라우저에서 `오늘 19시에 러닝할 거야` 입력 시 Open-Meteo 날씨 제안 표시 확인.
- 동일 일정 승인 2회 시 localStorage 일정 1건 유지 확인.
- `scripts/register-telegram-test.sh`는 승인값이 없을 때 종료 코드 2로 외부 등록을 차단함.

### 미완료·승인 대기

- `dev` Gateway는 중지 상태다.
- `dev` 프로필 Cron 작업은 없다.
- 다른 프로필과 Telegram 자격 증명 중복 경고가 있어 소유 프로필을 먼저 정해야 한다.
- 실제 일회성 Telegram 알림 생성·수신 검증은 사용자의 명시적 승인 후 진행한다.

### Telegram 승인 후 점검 결과

- 사용자는 `dev` 프로필을 Telegram 테스트 소유자로 승인했다.
- 안전한 키명 점검 결과 `dev/.env`에는 `TELEGRAM_BOT_TOKEN`과 `TELEGRAM_ALLOWED_USERS`가 없다.
- Telegram 관련 설정은 다른 프로필에만 존재하며, 프로필 간 중복 경고가 남아 있다.
- 토큰을 읽거나 복사하지 않고, `dev`로의 실제 Cron 등록·발송은 BLOCKED 상태로 유지했다.
- 이후 `dev`를 standalone Gateway로 설치·실행하고, Telegram polling 연결을 확인했다.
- 일회성 Cron을 Telegram 테스트 대상으로 등록했다.
- Hermes 실행 상태는 `completed`였고, 사용자가 Telegram에서 테스트 메시지 수신을 확인했다.
- 첫 실제 Telegram 전송 검증: PASS.

## 2026-11-04 — 한강 5km 공복 유산소 날씨 알림

### 작업 범위

- 한강 여의도 인근 좌표를 기준으로 Open-Meteo 시간별 예보를 조회하는 no-agent 스크립트를 추가했다.
- 기본 조건: 기온 5~25℃, 강수확률 30% 이하, 강수·눈 없음, 풍속 25km/h 이하.
- 조건을 만족하면 “한강 5km 공복 유산소” 제안 메시지를 출력하고, 조건을 만족하지 않으면 빈 출력을 내 Telegram 전달을 생략한다.
- 공복 운동을 의무화하거나 건강 상태를 진단하지 않고, 컨디션과 수분 섭취를 확인하도록 안내한다.
- `dev` 프로필 시간대를 `Asia/Seoul`로 설정했다.
- 반복 Cron `360294886eb8`을 매일 05:30에 `telegram` 전달 대상으로 등록했다.

### 검증

- `node tests/logfit-weather-alert.test.js`: PASS.
- 실제 Open-Meteo dry-run: 한강 위치·기온·강수확률·풍속을 포함한 알림 문구 생성 확인.
- `hermes -p dev cron list`: 05:30 KST, no-agent, `logfit-weather-alert.sh`, Telegram 대상 확인.
- `hermes -p dev cron status`: Gateway 실행·다음 실행 시각 확인.
- `hermes -p dev cron doctor`: 문제 없음.
- 첫 반복 알림의 실제 Telegram 수신은 다음 05:30 실행 후 별도 확인한다.

## 2026-11-04 — Telegram 운동 완료 메시지 LogFit 저장

### 작업 범위

- Hermes `agent:start` Gateway hook으로 Telegram 사용자 메시지를 수신한다.
- `5km 공복 유산소 완료, 평균 1km 6분 40초` 형식을 파싱한다.
- 거리, 평균 페이스(초/km), 총 운동 시간, 완료 상태를 LogFit 브리지에 저장한다.
- 동일 루틴·동일 완료 메시지는 다시 받아도 기록을 중복 생성하지 않는다.
- 브리지 `/api/state`를 통해 LogFit 홈 화면이 외부 완료 기록을 localStorage와 병합한다.
- `dev` Gateway에 `logfit-completion` hook을 설치하고 재시작했으며, 로그에서 hook 로드를 확인했다.

### 검증

- `node tests/logfit-completion.test.js`: PASS.
- 내부 hook 실행: 완료 기록 저장 및 중복 저장 방지 확인.
- Gateway 로그: `Loaded hook 'logfit-completion' for events: ['agent:start']` 확인.
- 브리지 `/health`: PASS.
- 기존 날씨·LogFit 2.0·Task 2·Task 3 회귀 테스트: 전체 PASS.
- 실제 Telegram 문장 수신 후 사용자 확인은 다음 단계로 남아 있다.

## 2026-11-04 — 주 3회 유산소 조깅 목표 알림

### 작업 범위

- 최근 7일 동안 완료된 러닝·조깅·유산소 기록을 집계한다.
- 완료 횟수가 3회 이상이면 Telegram 메시지를 보내지 않는다.
- 3회 미만이면 부족한 횟수와 집계 기간을 포함한 push를 보낸다.
- 매주 월요일 05:30 KST에 no-agent Cron으로 실행한다.
- 날씨 알림과 주간 목표 알림을 별도 Cron으로 분리했다.

### 등록·검증

- 주간 목표 Cron Job: `6acad8d7d0e4`
- 스케줄: `30 5 * * 1`
- 전달: Telegram
- `hermes -p dev cron doctor`: 두 작업 모두 문제 없음.
- 주간 목표 테스트: PASS.
- 목표 3회인 경우 무응답, 2회인 경우 “1회 더” push 조건을 테스트했다.

## 2026-11-04 — 무응답 후속 알림·흐린 날 실내 제안

### 작업 범위

- 05:30 날씨 알림 후 Telegram 응답이 없으면 05:40과 05:50에 각각 한 번씩 후속 알림을 보낸다.
- Telegram 사용자가 어떤 메시지라도 보내면 해당 날짜의 후속 알림을 중단한다.
- 후속 알림이 이미 발송된 경우 같은 번호를 중복 발송하지 않는다.
- 구름량 70% 이상이면 야외 러닝 대신 실내 근력운동·요가를 제안한다.
- 비·눈·강풍·기온 기준 미달이면 기존처럼 야외 러닝 알림을 생략한다.
- 05:30 날씨 알림 발송 이벤트와 Telegram 수신 이벤트를 로컬 브리지에 저장한다.

### 등록·검증

- 05:40 Cron Job: `21041d547ff6`
- 05:50 Cron Job: `576c5b7841ad`
- `hermes -p dev cron list`: 두 후속 작업 active 확인.
- `hermes -p dev cron doctor`: 4개 작업 모두 문제 없음.
- 무응답 후속 알림 테스트: PASS.
- 흐린 날 실내 제안 테스트: PASS.
- Gateway hook 재로드: PASS.

## 2026-11-04 — Google Calendar 기반 운동 가능 시간

### 작업 범위

- Google Calendar의 일정에서 바쁜 시간과 일정 전후 15분 여유를 제외한다.
- 30분 운동 후보 시간을 15분 간격으로 계산한다.
- 캘린더 연결이 없거나 OAuth가 만료되어도 05:30~21:30 기본 시간 후보를 제공한다.
- 이벤트 제목·참석자 등 상세 정보는 LogFit에 저장하지 않는다.
- 홈 화면에 “운동 가능한 시간” 카드와 연결 상태를 표시한다.
- Calendar 쓰기 기능은 추가하지 않고 읽기 전용으로 제한했다.

### 구현·검증

- `scripts/logfit-calendar.js`: 일정 정규화·바쁜 구간 제외·fallback 계산.
- `logfit-bridge`의 `/api/calendar/windows` endpoint 추가.
- 현재 API 응답: `connected: false`, `error: calendar_unavailable`, fallback 후보 반환.
- `gws auth status`: OAuth 토큰이 expired or revoked 상태임을 확인.
- Google Calendar 일정이 연결되면 같은 endpoint가 실제 바쁜 시간을 제외하도록 준비됨.
- 캘린더 후보 시간 테스트: PASS.

### 사용자 작업 필요

- 실제 Google Calendar 사용을 위해 `gws auth login` 재인증이 필요하다.
- 재인증 전에도 LogFit과 날씨·Telegram 기능은 기존 fallback으로 계속 작동한다.
- 이후 `gws auth login` 재인증 완료 후 `token_valid: true`를 확인했다.
- `gws calendar +agenda --today --timezone Asia/Seoul` 조회 성공: 오늘 일정 0건.
- `/api/calendar/windows` 응답이 `connected: true`, Google Calendar, 0 events, 기본 운동 후보 시간을 반환했다.

## 2026-11-04 — 1차 상세 기획 PPT 저장

- 산출물: `docs/LogFit_2.0_1차기획안.pptx`
- 구성: 16장
- 범위: 제품 방향, 문제, Agent 원칙, 현재 구현, 사용자 흐름, 날씨 정책, Telegram, 아키텍처, 데이터 모델, Google Calendar, 평가 지표, 범위, 위험 경계, 발표 데모, 2차 검토 결정사항.
- `python-pptx`로 생성 후 슬라이드 수와 주요 텍스트 구조를 재검증했다.
- Git commit·push는 실행하지 않았다.

## 2026-11-05 — Phase 1-1 입력 채널 통합

### 작업 범위

- 입력 판별을 `record / schedule / request / other`로 분리했다.
- 사용자의 미래 계획(`내일 러닝할 거야`, `오늘 저녁에 요가할 예정이야`)은 `schedule`로 분류해 기존 시간 확인 흐름으로 보낸다.
- 계획 생성 요청은 `request`로 분류해 멀티스텝 계획 체인 대기 상태로 보낸다.
- Telegram 라우터와 웹 입력이 같은 LogFit 자연어 파서를 재사용하도록 연결했다.
- 기록 문장은 저장하지 않고 확인 대기 메시지를 생성한다.
- Telegram 판별 결과와 근거를 `decision_log` 이벤트로 저장한다.
- Telegram·웹 기록 표시 앞에 종목별 이모지를 추가했다.

### 검증

- `node tests/logfit-intent.test.js`: PASS.
- `node tests/logfit-telegram-router.test.js`: PASS.
- 기존 Task 2·Task 3·LogFit 2.0·브리지·Calendar·Telegram·날씨 회귀 테스트: 전체 PASS.
- `index.html` 내장 JavaScript 문법 검사: PASS.
- `git diff --check`: PASS.

## 2026-11-05 — Phase 1-2 멀티스텝 계획 체인

### 작업 범위

- Calendar 빈 시간, 날씨 수치, 최근 7일 기록을 순서대로 읽는 계획 체인을 추가했다.
- 제안의 `options`를 문자열이 아닌 `{label, date, time, activity, body_part, duration_min, indoor}` 객체로 저장했다.
- 제안 근거에 캘린더 시간과 기온·강수확률·풍속을 실제 값으로 기록한다.
- Calendar·날씨 실패 시 기본 슬롯과 날씨 미확인 fallback을 사용한다.
- 최근 48시간 같은 근력 부위를 회피하는 규칙을 추가했다.
- 승인 시 plan item ID와 cron ID를 `executed_action`에 기록하는 구조를 추가했다.
- 24시간 무응답 제안을 `none`으로 확정하는 만료 함수를 추가했다.
- 05:30 날씨 알림과 같은 시각의 계획 알림은 기존 날씨 cron ID를 사용해 합치는 판단 함수를 추가했다.
- 계획 승인 저장을 위해 브리지에 `plans`와 `/api/plans`를 추가했다.
- Telegram 계획 요청은 실제 체인 실행 결과와 수치 근거를 포함한 제안 메시지를 생성한다.

### 검증

- 전체 회귀 테스트: PASS.
- 계획 체인 정상 실행·Calendar 실패·날씨 실패 테스트: PASS.
- 제안 객체 구조·수치 근거·48시간 부위 회피·승인 실행 ID·무응답 만료·알림 병합 테스트: PASS.
- `index.html` JavaScript 및 Python hook 문법 검사: PASS.
- `git diff --check`: PASS.

## 2026-11-05 — Phase 1 응답 처리 경로

### 작업 범위

- 가장 최근 대기 중인 suggestion 또는 기록 확인을 Telegram 응답에 매핑한다.
- `1안 승인`, `대안 선택`, `거절`, `저장`, `수정`, `취소` 텍스트 응답을 처리한다.
- 승인 시 plan item 저장, executed_action의 plan item ID·cron ID 기록, 중복 알림 병합 판단을 수행한다.
- 거절 1회는 대안을 재제안하고, 두 번째 거절은 종료한다.
- 같은 suggestion의 중복 응답은 실행하지 않고 이미 처리된 응답으로 반환한다.
- 기록 확인 저장·수정·취소와 대기 없음 응답을 처리한다.
- Gateway hook이 응답 처리 경로를 일반 입력 판별보다 먼저 실행한다.
- fallback 계획의 첫 제안 시간을 06:00으로 고정했다.

### 검증

- 승인·대안·거절 재제안·두 번째 거절·중복 응답·대기 없음·기록 저장 테스트: PASS.
- 실제 임시 Gateway hook 실행에서 계획 제안 후 `1안 승인`이 plan item과 executed_action을 저장하는 것을 확인했다.
- 기존 Task 2·Task 3·LogFit 2.0·브리지 회귀 테스트: PASS.
- 내장 JavaScript 문법 검사와 `git diff --check`: PASS.

## 2026-11-05 — 05:30 알림 병합

### 작업 범위

- 06:00 운동의 알림 시각을 05:30으로 계산한다.
- 기존 날씨 알림 Job `360294886eb8`에 승인된 계획을 합치고 별도 Cron을 생성하지 않는다.
- plan item에 `reminder_at=2026-11-06T05:30:00+09:00`과 `cron_job_id=360294886eb8`을 기록한다.
- 날씨 알림 메시지에 06:00 러닝 계획과 실제 기온·강수·풍속을 함께 표시한다.
- 알림 병합 근거를 `decision_log`에 저장한다.
- 확인 메시지를 `05:30에 알려드릴게요`로 통일한다.

### 검증

- 날씨 알림 병합 테스트: PASS.
- 승인 응답의 plan item reminder·cron ID 테스트: PASS.
- 실제 runtime plan item: `plan-item-1`, 06:00 러닝 30분, 05:30 알림, Job `360294886eb8`.

## 2026-11-05 — 응답자 단일화와 기록 정리

### 작업 범위

- 대기 중인 suggestion·기록 확인 응답은 LogFit 응답 처리기가 먼저 처리한다.
- 대기 중인 것이 없는 일반 문장은 hook이 출력하지 않고 일반 대화 에이전트로 넘긴다.
- 중복 운동 기록 파일을 삭제했다.
- LogFit runtime records를 11월 4일 공복 유산소 5km와 하체 근력운동 60분, 총 2건으로 정리했다.
- 폴링 → Gateway hook → 응답 처리기 승인과 일반 대화 handoff 통합 테스트를 추가했다.

### 검증

- `node tests/logfit-hook-integration.test.js`: PASS.
- 응답·날씨 병합·Task 3·후속 알림 테스트: PASS.
- 실제 11월 4일 records: 2건, 공복 유산소 32.5분·하체 근력운동 60분.
- 최신 hook 설치 후 Gateway 재시작: PASS.

## 2026-11-05 — 코치 에이전트 대시보드 1차 개편

### 작업 범위

- 입력창을 기록·요청 통합 문구로 바꿨다.
- `오늘의 판단 로그`에 결정·근거·도구·상태를 표시한다.
- 승인 대기 suggestion을 `다음 제안` 카드로 표시한다.
- `오늘의 코칭`에 제안 수와 수용 건수·수용률을 표시한다.
- 건강 요약 영역을 하단으로 배치했다.
- 브리지 runtime의 식사·운동 records를 원래 type으로 대시보드에 반영한다.
- 기록 확인 영역 누락으로 초기화가 중단되던 기존 화면 구조를 복구했다.

### 검증

- `node tests/logfit-dashboard.test.js`: PASS.
- 전체 회귀 테스트: PASS.
- 브리지 서버 `http://127.0.0.1:8787/health`: PASS.
- HTTP 화면에서 판단 로그·수용률·11월 4일 92.5분 집계 표시: PASS.
- 공유 브라우저 화면 확인: PASS.

## 2026-11-05 — Google Calendar 인증·브리지 복구

### 원인

- 실제 gws 인증 소스: 로컬 OAuth2 설정 기반.
- 사용자 계정 식별자는 기록하지 않는다.
- 환경변수 access token·credentials 파일은 사용되지 않았다.
- `credentials.enc`에는 Calendar read-only scope가 있었지만, `token_cache.json`의 이전 access token이 재사용되어 403 `ACCESS_TOKEN_SCOPE_INSUFFICIENT`가 발생했다.

### 조치

- 기존 `token_cache.json`을 백업하고 삭제해 새 scope의 access token을 발급하게 했다.
- 브리지를 재시작했다.
- `gws calendar +agenda` 조회 성공을 확인했다.
- `+agenda` 응답의 `events` 형식을 브리지 Calendar 정규화 함수가 읽도록 수정했다.

### 최종 확인

- `/health`: `ok: true`.
- `/api/calendar/windows`: `connected: true`, `source: Google Calendar`, `events_considered: 2`.
- 기존 fallback은 API 오류 시 계속 유지된다.

## 2026-11-05 — 참조 레이아웃 기반 대시보드 교체

### 작업 범위

- `docs/design/dashboard-reference.html`의 CSS 변수·클래스·DOM 구조를 `index.html`에 그대로 적용했다.
- 기존 Daily Wellness Log 히어로, Calendar 별도 카드, 세로 1열 MVP 구조를 제거했다.
- `data-logfit` 지점에 status·판단 로그·다음 제안·주간 계획·균형·제안 통계·메모리·신체 지표를 바인딩했다.
- Telegram과 같은 `/api/responses` 응답 처리기를 대시보드 승인·대안·거절 버튼에 연결했다.
- CSV 내보내기를 제안과 응답 카드 하단으로 이동했다.
- 390px에서 가로 overflow가 없는 것을 확인했다.

### 검증

- 전체 테스트: PASS.
- 1280px 브라우저 확인: PASS.
- 390px 브라우저 확인: PASS.
- 390px `clientWidth=375`, `scrollWidth=375`: PASS.
- 증빙 스크린샷:
  - `docs/evidence/2026-11-06/dashboard-1280.png`
  - `docs/evidence/2026-11-06/dashboard-390.png`

## 2026-11-05 — 3km 러닝 라우팅 보강

### 작업 범위

- `완료·성공·했어·했다·뛰었어·끝냈어·다녀왔어·먹었어·마셨어` 완료 표현과 거리·시간·종목 단어를 기록 후보 판별에 추가했다.
- pending suggestion 여부와 관계없이 운동·식사·휴식 기록은 LogFit parser로 라우팅한다.
- `3km 달리기 성공`을 `러닝 · 3km` 기록 확인 메시지로 변환한다.
- 기존 동일 기록을 중복 저장하지 않도록 확인 저장에 중복 검사를 추가했다.
- 2026-11-05 러닝 기록을 `distance_km=3`, `pace_sec_per_km=420`, `duration_min=21`, `completion=completed`로 runtime에 저장했다.
- 일반 대화 규칙에 운동·식사·휴식 기록을 파일이나 메모리에 저장하지 않는 원칙을 추가했다.
- 잘못 재생성된 중복 운동 기록 파일을 삭제했다.

### 검증

- `3km 달리기 성공` 라우팅 통합 테스트: PASS.
- 일반 문장 hook 미응답 테스트: PASS.
- 05:30 후속 suggestion accepted 상태 확인: PASS.
- 확인 메시지 Telegram 전달 Job `de18ceb1045f`: PASS, 2026-11-05 06:51:36.
- Calendar API 403 해결 확인: `gws calendar +agenda`가 일정 2건을 반환했고 브리지도 `connected=true`.


### 작업 범위

- 주간 실제 칸에서 계획이 없고 운동 기록도 없으면 `휴식`으로 표시한다.
- 계획은 있었지만 실제 기록이 없으면 `미수행`으로 표시한다.
- Telegram 체중·체지방률·근육량 입력을 추가했다.
- 명시 날짜를 `record_date`로 저장하고 확인 후 `body_stats`에 보존한다.
- 대시보드 `나의 변화` 카드가 최신 body_stats를 표시한다.
- 저장 확인 응답은 `기록했어요.` 한 번만 반환한다.

### 검증

- 주간 상태 판정 테스트: PASS.
- body stats 파싱·라우팅·응답 저장 테스트: PASS.
- 임시 Gateway hook 통합 실행: PASS.
- 전체 회귀 테스트: PASS.

## 2026-11-06 — 영어 운동명 인식

### 작업 범위

- Telegram과 웹이 공유하는 입력 판별·문장 파서에 영어 운동명 패턴을 추가했다.
- `animal flow yoga`, `yoga`, `running`, `jogging`, `swimming`, `cycling`, `walking`, `pilates`, `strength`, `workout`, `exercise`, `hiking`, `jump rope` 등을 운동 기록으로 인식한다.
- 명시적인 운동 시간·거리와 운동명이 있으면 완료 표현이 없어도 기록 확인 대상으로 분류한다.
- 미래 계획 표현은 기존처럼 계획 흐름으로 분리한다.

### 검증

- `node tests/logfit-telegram-router.test.js`: PASS.
- 전체 `tests/*.test.js`: PASS.
- `index.html` 내장 JavaScript 문법 검사: PASS.
- 전체 JavaScript 문법 검사와 `git diff --check`: PASS.
- `11월 5일 오후 8시30분 animal flow yoga 50분, 점심은 봉골레 파스타`에서 운동 50분과 점심 식사 1건을 각각 추출하는 것을 확인했다.

## 2026-11-06 — 중간고사 P0/P1 안정성 점검

### 원인과 수정

- Telegram `event_id` 중복 방지와 활성 `pre_gateway_dispatch` 단일 진입 경로를 보강했다.
- Telegram `chat_id`를 대기 작업 소유자로 연결해 다른 대화의 `저장`·`승인`·`취소`가 실행되지 않도록 했다.
- 대기 작업이 여러 개일 때 `저장`·`승인`·`취소`를 임의 작업에 적용하지 않고 대상 확인을 요구하도록 했다.
- Telegram 수신 이벤트를 runtime에 기록해 사용자가 응답하면 05:40·05:50 후속 알림을 중단하도록 했다.
- 동일 예보 시각의 날씨 알림 재실행을 차단했다.
- Calendar 브리지가 systemd 환경의 `node` PATH 누락으로 fallback 처리되던 원인을 수정했다.
- 통증·부상·심한 피로 입력 시 고강도 추천을 보류하고, Calendar 실패·날씨 실패·최근 기록 부족을 근거에 명시했다.
- 대시보드의 하드코딩된 연결 문구를 runtime 판단 로그 수로 바꾸고, 중복 로그 제거·도구별 결과·주간 상태·신체 데이터 출처를 표시하도록 했다.
- 추적 문서와 실행 스크립트에서 개인 절대경로·계정 식별자·Telegram 대상 식별자를 제거하고 Python 캐시를 제외했다.

### 검증

- P0 회귀 테스트: PASS.
- 활성 Gateway plugin fake adapter 통합 테스트: 동일 inbound event 2회 입력 시 `sent_count=1`, 두 번째 결과 `action=skip`, `reason=logfit_duplicate_event`.
- 전체 `tests/*.test.js`: PASS.
- 전체 JavaScript·shell·Python 문법 검사 및 `git diff --check`: PASS.
- 실제 Gateway 재시작 후 `pre_gateway_dispatch registered`, Telegram polling 연결, 4개 기존 Cron active, `cron doctor` 문제 없음 확인.
- 실제 브리지 `/health`: PASS.
- 실제 `/api/calendar/windows`: `connected=true`, Google Calendar, 일정 3건, 운동 가능 시간 44개 확인.
- 실제 Open-Meteo: HTTP 200 및 시간별 응답 구조 확인.
- 실제 대시보드: 데스크톱 overflow 없음, 390px에서 `clientWidth=375`, `scrollWidth=375`, overflow 없음.

### 사용자 승인 대기 또는 미실행

- 실제 Telegram 메시지 발송·수신 확인: NOT TESTED. 사용자 승인 없이 발송하지 않았다.
- 운영 중인 Cron 생성·변경·삭제: 실행하지 않았다.
- 알림 허용 시간·최대 후속 횟수·일시 중지·반복 취소용 사용자 설정 UI: 기존 기능에 없어 제안만 남겼다.
- 선호 자동 학습·선호 수정·삭제: 저장 구조와 UI가 없어 구현 완료로 표시하지 않았다.

## 2026-11-07 — Telegram 날씨 질문을 운동 알림 기준으로 통일

### 원인과 수정

- Telegram의 단순 날씨 질문이 LogFit 경로를 통과하지 않아 일반 에이전트의 기상청 검색 응답으로 처리되던 불일치를 확인했다.
- `scripts/logfit-weather-query.js`를 추가해 기존 운동 알림과 동일한 Open-Meteo·여의도 한강 좌표·기온/강수/눈/풍속 판정을 재사용하도록 했다.
- 단순 날씨 질문은 등록된 `한강 여의도 인근` 날씨로 바로 답하고 위치를 묻지 않도록 활성 `logfit-gateway-intercept` 플러그인에 연결했다.
- 운동 추천이 포함된 날씨 질문은 기존 운동 계획 제안 경로를 유지했다.

### 검증

- 날씨 질문 RED 테스트 후 구현: PASS.
- 전체 `tests/*.test.js`: PASS.
- 실제 Open-Meteo 호출: `0.7℃`, `temperature_outside_range`, `운동 알림 기준: 미충족` 응답 확인.
- Gateway 재시작 후 `pre_gateway_dispatch registered` 확인.
- 임시 runtime·fake adapter 통합 테스트: 여의도 한강/Open-Meteo 응답 1회 전송 및 `action=skip`: PASS.
- `node --check`, Python 문법 검사, `git diff --check`: PASS.

### 사용자 승인 대기 또는 미실행

- 실제 Telegram 질문 발송·수신 확인: 사용자 승인 없이 실행하지 않았다.
- 커밋·push·PR: 실행하지 않았다.

## 2026-11-07 — 최종 목표 및 기말까지 일일 검증 계획 문서화

- 기존 1차 기획안과 날씨 구현 계획을 보존하고, 코칭 에이전트·아침 날씨 제안·운동 결과 기록·다음날 검토·운동앱 input/output 연동 목표를 별도 문서로 정리했다.
- 정상·부적합·API 실패 날씨 테스트, 자연어 기록 테스트, 전날 기록 기반 코칭 테스트, 운동앱 CSV/JSON import 테스트, Telegram·runtime·dashboard 일치 검사를 일일 체크리스트로 정의했다.
- 기말 시연 시나리오, 평가 지표, 일일 증빙 기록 양식, 개인정보·외부 전달 경계를 문서에 포함했다.
- 문서: `docs/superpowers/specs/2026-11-07-logfit-2-0-final-goal-and-test-plan.md`

## 2026-11-07 — 조건문을 완료 운동으로 오인한 Telegram 분류 수정

- 실제 Telegram 대화에서 `오늘 일정은 대학원 수업이야. 운동을 했다면 피곤했을 것 같기도 해`를 완료 운동으로 잘못 분류한 사례를 확인했다.
- 원인은 `했다` 같은 완료 표현만 보고 `했다면`, `했을 것`, `했으면` 같은 가정·조건 표현을 제외하지 않은 것이었다.
- 공용 Telegram intent 라우터와 대시보드 내장 분류 로직에 가정·조건 표현 제외 규칙을 적용했다.
- 조건문 원문과 조건문을 정정하는 문장은 LogFit 기록 응답을 보내지 않고 일반 대화 경로로 넘긴다.
- 회귀 테스트 2건과 임시 Gateway fake adapter 테스트를 추가해 재발을 막았다.

### 검증

- RED 테스트 확인 후 수정: PASS.
- 전체 `tests/*.test.js`: PASS.
- `index.html` 내장 JavaScript 문법: PASS.
- Node·Python 문법 검사와 `git diff --check`: PASS.
- 임시 Gateway 입력: 조건문에 대해 outbound 0회, LogFit 결과 `None`: PASS.

## 2026-11-07 — 주간 계획·실제 이전 주 탐색

- `이번 주 계획 vs 실제` 카드에 이전 주(`<`)·다음 주(`>`) 이동 버튼을 추가했다.
- 선택한 주의 KST 월요일을 기준으로 계획, 완료 운동, 휴식, 미수행 상태와 주간 범위를 다시 렌더링한다.
- 현재 주는 `계획과 실제 수행`, 이전 주는 `지난 주 계획과 실제 수행`으로 표시해 조회 범위를 구분한다.

### 검증

- 주간 이동 RED 테스트 후 구현: PASS.
- 전체 `tests/*.test.js`: PASS.
- 내장 JavaScript 2개 스크립트 문법 검사: PASS.
- 브라우저 확인: 현재 `11. 2. (월) ~ 11. 8. (일)`에서 `<` 클릭 후 `10. 26. (월) ~ 11. 1. (일)`로 변경, 7개 날짜 표시: PASS.
- 커밋: 사용자 브라우저 확인 후 진행 예정.

## 2026-11-14 — 운동 결과 사진 카메라 입력 1단계

### 작업 범위

- Telegram을 OCR 입력 경로로 사용하지 않고, LogFit 앱에서 운동 결과 사진을 선택하는 입력 UI를 추가했다.
- 모바일 후면 카메라를 우선 사용하도록 `accept="image/*"`와 `capture="environment"`를 적용했다.
- 선택한 사진의 미리보기, 파일명 표시, 다시 선택 기능을 추가했다.
- 이번 단계에서는 OCR 분석·기록 저장은 실행하지 않고 카메라 입력과 미리보기까지만 구현했다.

### 검증

- RED 테스트: `tests/logfit-photo-input.test.js`가 카메라 입력 요소가 없어 실패하는 것을 확인했다.
- GREEN 테스트: `node tests/logfit-photo-input.test.js` — PASS.
- 전체 `tests/*.test.js` — PASS.
- `git diff --check` — PASS.
- 브라우저에서 `file:///home/jhkim/logfit-mvp/index.html`을 열어 카메라 버튼, `capture="environment"`, 미리보기 초기 숨김 상태를 확인했다.

### 사용자 확인 대기

- 사진 촬영 후 실제 미리보기 동작은 사용자 브라우저에서 확인해야 한다.
- OCR 엔진 연결과 운동 기록 저장은 다음 단계다.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-14 — 운동 결과 OCR 요청 대기 연결

### 작업 범위

- `운동결과 확인해줘`, `운동 결과 확인해 줘` 같은 문장을 사진 OCR 요청으로 인식하는 함수를 추가했다.
- 사진을 첨부하면 입력 문장을 확인해 `OCR 분석 준비 완료 · 저장 전 확인` 또는 사진 첨부 안내 상태를 표시하도록 연결했다.
- 아직 OCR 엔진을 호출하거나 운동 기록을 저장하지 않는다.
- OCR 원문과 구조화된 운동값을 확인 카드로 보여 주는 다음 단계의 진입점만 구현했다.

### 검증

- RED 테스트: `tests/logfit-photo-request.test.js`가 요청 인식 함수가 없어 실패하는 것을 확인했다.
- GREEN 테스트: `node tests/logfit-photo-request.test.js` — PASS.
- 전체 `tests/*.test.js` — PASS.
- `git diff --check` — PASS.
- 브라우저에서 `LogFitPhotoRequest.isRequest("운동결과 확인해줘")`가 `true`이고 카메라 입력의 `capture`가 `environment`임을 확인했다.

### 사용자 확인 대기

- 실제 OCR 엔진 연결 전 단계다.
- 운동 결과 샘플 이미지는 OCR 엔진을 붙인 뒤 정확도 검증에 사용하면 된다.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-14 — Apple 건강 운동결과 OCR 해석기

### 작업 범위

- Apple 건강/피트니스 운동 결과 캡처에서 OCR로 읽힌 원문을 구조화된 운동 기록으로 변환하는 parser를 추가했다.
- 운동 종류, 거리, 운동 시간, 평균 페이스, 활동 에너지, 평균 심박수를 추출한다.
- 이미지에 없는 값은 `null`로 두고 추정하지 않는다.
- 결과는 `source: apple_health_screenshot`, `confirmation_status: pending`으로 생성한다.
- 실제 이미지 OCR 엔진 호출과 확인 카드 연결은 다음 단계로 남겼다.

### 검증

- RED 테스트 후 구현: `tests/logfit-apple-health-ocr.test.js` — PASS.
- 합성 Apple 건강 OCR 원문에서 운동 종류·거리·시간·페이스·칼로리·심박수 추출 확인.
- 전체 `tests/*.test.js` — PASS.
- `git diff --check` — PASS.
- 브라우저에서 `LogFitAppleHealthOcr.parse()` 결과와 `pending` 상태 확인.

### 사용자 확인 대기

- 실제 iPhone 건강 캡처를 이용한 OCR 정확도 검증은 아직 하지 않았다.
- OCR 엔진 연결 후 실제 캡처에 맞춰 필드 위치·표현을 보정해야 한다.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-14 — Tesseract.js 실제 OCR 연결

### 작업 범위

- 브라우저에서 동작하는 Tesseract.js OCR 엔진을 연결했다.
- `운동결과 확인해줘`와 사진이 함께 있으면 OCR 처리를 시작한다.
- OCR 진행률을 화면에 표시한다.
- OCR 완료 후 Apple 건강 운동 결과 확인 카드를 표시한다.
- 확인 카드에는 운동 종류·거리·시간·페이스·활동 에너지·평균 심박수를 표시한다.
- 현재 단계에서는 결과를 `pending`으로만 표시하며 저장 버튼 연결은 다음 단계다.

### 검증

- RED 테스트 후 구현: `tests/logfit-photo-ocr-engine.test.js` — PASS.
- 전체 `tests/*.test.js` — PASS.
- `git diff --check` — PASS.
- 브라우저에서 Tesseract.js 로드 확인.
- 로컬 PNG 첨부 후 실제 OCR 실행, 100% 진행률, `OCR 완료 · 확인 필요`, 결과 카드 표시 확인.
- 운동 이미지가 아닌 대시보드 PNG를 사용했으므로 실제 운동값 정확도는 아직 검증하지 않았다.

### 사용자 확인 대기

- 실제 iPhone 건강 운동 결과 캡처로 OCR 정확도를 확인해야 한다.
- 사용자 수정·확정 저장과 대시보드 반영은 다음 단계다.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-14 — 사진 선첨부 후 문장 입력 OCR 누락 수정

### 원인

- 사용자가 사진을 먼저 첨부하고 `운동결과 확인 후, 기록해줘`를 나중에 입력하면, 기존 코드는 사진 첨부 시점에만 OCR 요청 여부를 검사했다.
- 그 결과 사진은 미리보기되지만 OCR은 실행되지 않았다.

### 수정

- 사진 파일을 임시 상태로 보관한다.
- 입력창 내용이 바뀔 때마다 OCR 요청 문장인지 확인한다.
- 사진이 이미 있고 OCR이 아직 시작되지 않았다면 입력 순서와 관계없이 OCR을 시작한다.
- 중복 실행 방지를 위해 `photoOcrStarted` 상태를 추가했다.

### 검증

- 회귀 테스트를 먼저 실패시킨 뒤 구현했다.
- 전체 `tests/*.test.js` — PASS.
- `git diff --check` — PASS.
- 브라우저에서 사진 선첨부 → `운동결과 확인 후, 기록해줘` 입력 순서를 재현했다.
- 결과: `OCR 완료 · 확인 필요`와 운동 결과 확인 카드 표시.

### 사용자 확인 대기

- 실제 iPhone 건강 캡처로 운동값이 정확히 추출되는지 확인해야 한다.
- 사용자 수정·확정 저장은 아직 다음 단계다.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-16 — PWA 기반 구현 및 리뷰 수정

### 구현

- `manifest.webmanifest`와 192px·512px PNG 아이콘을 추가했다.
- `service-worker.js`를 추가해 앱 셸 캐시와 bridge/API 비캐시 원칙을 분리했다.
- `index.html`에 모바일 viewport, 테마 색상, iOS 설치 메타데이터, Service Worker 등록을 추가했다.
- 앱 초기 예시 운동 결과는 숨김 상태로 바꿔 bridge 연결 실패 시 실제 기록처럼 보이지 않게 했다.
- 앱 진입 문서와 manifest는 네트워크 우선으로 갱신하고, 오프라인일 때만 캐시로 대체하도록 수정했다.

### 검증

- `node tests/logfit-pwa.test.js` — PASS.
- `for f in tests/*.test.js; do node "$f"; done` — PASS.
- `node --check service-worker.js` 및 `git diff --check` — PASS.
- 390px 브라우저: `clientWidth=390`, `scrollWidth=390`, manifest 로드, Service Worker activated/controlled, 입력창·사진 버튼 표시 — PASS.
- 네트워크 차단 후에도 앱 셸·입력창·사진 버튼 표시, 초기 예시 기록 숨김 — PASS.

### 사용자 확인 대기

- 브라우저 화면은 사용자가 직접 확인해야 한다.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-16 — 주간 계획 요일 분해 오류 수정

### 원인

- 주간 계획 입력을 단일 운동·단일 날짜 계획으로 파싱해 첫 운동인 요가와 문장 안의 일요일만 저장했다.
- 주간 계획 저장 API도 한 번에 하나의 계획만 처리했다.
- 주간 화면은 같은 날짜의 계획을 첫 번째 항목만 표시했다.

### 수정

- 월요일 기준 KST 주간을 계산해 요일 목록을 날짜로 변환했다.
- `월,수,목 요가`, `금,일요일 러닝`, `월,화,금 근력운동`을 8개 계획으로 분해한다.
- 주간 계획 저장 API가 여러 계획을 한 번에 저장하고 중복 저장을 방지한다.
- 잘못 저장된 `plan-2026-11-22`의 일요일 요가 계획을 제거했다.
- 11월 16~22일 계획을 요가 3건, 러닝 2건, 근력운동 3건으로 다시 저장했다.
- 같은 날짜에 계획이 2개면 주간 화면에 모두 표시하도록 수정했다.

### 검증

- `node tests/logfit-weekly-plan.test.js` — PASS.
- 전체 `tests/*.test.js` — PASS.
- 390px 브라우저에서 `11. 16. (월) ~ 11. 22. (일)` 확인.
- 월요일 요가·근력운동, 화요일 근력운동, 수·목 요가, 금요일 러닝·근력운동, 토요일 휴식, 일요일 러닝 표시 확인.
- 주간 계획 8건, 실제 완료 0건 확인.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-16 — 음성 운동 기록 1단계

### 구현

- 마이크 버튼을 실제 `SpeechRecognition`/`webkitSpeechRecognition` API에 연결했다.
- 한국어(`ko-KR`) 음성인식과 듣기·중지 상태를 추가했다.
- 인식 결과를 입력창에만 넣고, 사용자가 수정한 뒤 기존 기록 파서를 제출하도록 했다.
- 브라우저 미지원·마이크 권한 거부·인식 실패 안내를 추가했다.
- 음성 결과를 자동 저장하지 않는다.

### 검증

- `node tests/logfit-voice-input.test.js` — PASS.
- 전체 `tests/*.test.js` — PASS.
- `node --check scripts/logfit-bridge.js` 및 `git diff --check` — PASS.
- 390px 브라우저: 음성 API 지원, 마이크 버튼 활성화, 가로 넘침 없음 — PASS.
- 브라우저에서 마이크 권한 거부 안내와 입력창 미저장 상태 확인.
- 사용자 브라우저 확인 및 커밋 승인 대기.

## 2026-11-27 — 사진 OCR 날짜·저장 피드백 점검

### 원인

- OCR 날짜 파서가 OCR 본문의 한국어 날짜만 읽고 `20261124.png` 파일명을 날짜 입력으로 사용하지 않았다.
- 사진 저장 요청은 실행됐지만 성공·실패 상태가 OCR 카드 상단에만 표시되어, 하단 저장 버튼을 누른 뒤 화면상 반응이 없는 것처럼 보였다.

### 수정

- 한국어·슬래시 구분·파일명 압축 날짜 형식을 `YYYY-MM-DD`로 변환한다.
- OCR 실행 시 선택한 이미지 파일명을 파서에 전달한다.
- 저장 버튼에 `저장 중…`, `저장 완료`, `이미 저장됨`, `다시 저장` 상태를 표시한다.
- 버튼 옆에 저장 상태 안내를 추가한다.

### 검증

- OCR 날짜 회귀 테스트, 사진 OCR 엔진·확인 테스트, 기존 Task 2·Task 3 테스트 — PASS.
- 실제 브라우저에서 날짜 `2026-11-24` 표시 확인.
- 실제 브라우저에서 저장 버튼이 `저장 중…`으로 바뀐 뒤 API 응답에 따라 `이미 저장됨`으로 바뀌는 것 확인.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-27 — 이미지 #3 요가 OCR·저장 실패 수정

### 원인

- OCR 활동명 정규식에 `요가`가 없어 운동 종류가 `확인 필요`로 남았다.
- Apple Health OCR 원문의 `운동 시간`이 일반 요청 의도로 분류되어 사진 OCR 저장 API가 `recommendation requests must use the suggestion approval flow` 오류를 냈다.

### 수정

- 요가·필라테스와 영문 yoga·pilates를 OCR 운동 종류 후보에 추가했다.
- `source: photo_ocr`인 완료 기록만 저장할 때는 일반 자연어 의도 분류를 건너뛰도록 브리지를 분기했다.

### 검증

- 이미지 #3 형태의 OCR 입력에서 `요가`, `2026-11-26`, `45분` 추출 확인.
- 사진 OCR 브리지 저장 회귀 테스트 — PASS.
- 사진 OCR·날짜·확인 피드백 및 기존 Task 2·Task 3 테스트 — PASS.
- 브리지 문법 검사와 `git diff --check` — PASS.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-27 — 오늘 제안 자동 생성·선호 학습 연결

### 원인

- 대시보드가 `/api/dashboard-suggestions`를 자동 호출하지 않아 오늘 승인 대기 제안이 생성되지 않았다.
- 제안 승인 처리에서 `memory_rules`를 갱신하지 않아 설정 화면이 계속 비어 있었다.

### 수정

- 오늘 날짜의 제안이 없을 때 대시보드 로드 시 한 번만 제안을 생성하고, 같은 날짜에는 중복 생성하지 않도록 했다.
- 제안 승인 시 운동 종류와 승인 시각을 `memory_rules`에 기록하도록 했다.

### 검증

- 자동 제안 생성·중복 방지 테스트 — PASS.
- 승인 후 학습 선호 저장 테스트 — PASS.
- 390px 브라우저에서 `11월 27일 13:00 러닝 · 승인 대기` 표시 확인.
- 실제 승인 버튼은 사용자 확인 전 누르지 않았다.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-28 — 근무시간 기반 운동 제안 시간 보정

### 사용자 기준

- 회사 근무시간은 09:00~18:00이다.
- 러닝은 06:30~07:00 또는 저녁 시간대에 제안한다.

### 수정

- 09:00~18:00 시간대 후보를 제외했다.
- 06:30~07:00을 우선하고, 없으면 18:30 이후 후보를 사용한다.
- 기존 승인 대기 제안이 근무시간과 충돌하면 자동 종료하고 새 시간대 제안으로 교체한다.

### 검증

- 근무시간 제안 회귀 테스트 — PASS.
- 기존 전체 테스트 — PASS.
- 390px 브라우저에서 `11월 28일 06:30 러닝 · 승인 대기` 표시 확인.
- 승인 버튼은 사용자 확인 전 누르지 않았다.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-28 — 제안 승인 대상 충돌 수정 및 실제 승인 검증

### 원인

- 승인 대기 제안이 여러 개 남아 있었지만 화면이 `pending_id`를 보내지 않아 브리지가 `needs_target`을 반환했다.
- 이전 날짜의 승인 대기 제안이 남아 다음 승인 대상 충돌을 만들 수 있었다.

### 수정

- 제안 버튼에 해당 이벤트 ID를 `data-pending-id`로 연결했다.
- 승인·대안·거절 요청에 `pending_id`를 전달한다.
- 이전 날짜의 승인 대기는 자동 만료 처리한다.
- 근무시간과 충돌하는 현재 날짜 대기는 자동 종료하고 유효한 시간대 제안만 유지한다.

### 검증

- 승인 대상 ID 회귀 테스트 — PASS.
- 전체 `tests/*.test.js`, JavaScript 문법 검사, `git diff --check` — PASS.
- 실제 브라우저에서 `1안 승인` 요청이 `accepted`로 처리됐다.
- 2026-11-28 06:30 러닝 계획과 러닝 선호가 저장됐다.
- 승인 후 승인 대기 항목 0건을 확인했다.
- 커밋·push·PR은 실행하지 않았다.

## 2026-11-28 — 06:00 Telegram 운동 제안과 PWA push 준비

### Telegram

- 매일 06:00 KST에 오늘 운동 제안을 생성하는 무에이전트 스크립트를 추가했다.
- Telegram 메시지에는 1안·대안·근거·승인/대안/거절 응답 문구를 포함한다.
- Cron ID: `1776aa1a1c42`
- 전달 대상: `telegram:8728656188`
- 다음 실행: `2026-11-29T06:00:00+09:00`
- 현재 Cron은 등록만 검증했으며, 미래 실행을 임의로 앞당겨 발송하지 않았다.

### PWA push

- Telegram과 PWA가 같은 suggestion payload를 사용하도록 공통 payload builder를 추가했다.
- Service Worker에 `push` 수신과 `notificationclick`으로 코칭 화면을 여는 처리를 추가했다.
- 실제 iPhone push 수신은 HTTPS 설치, 알림 권한, PushSubscription 저장, VAPID/Web Push 발송 서버가 추가로 필요하다.
- 따라서 현재는 Telegram 자동 발송이 운영 경로이고, PWA push는 수신 셸과 payload 계약까지 준비된 상태다.

### 검증

- 일일 제안 Telegram·Web Push payload 테스트 — PASS.
- PWA push·notificationclick 구조 테스트 — PASS.
- 전체 `tests/*.test.js`, JavaScript 문법 검사, `git diff --check` — PASS.
- Cron 목록에서 06:00 스케줄·Telegram 대상·Gateway 실행 상태 확인.
- 커밋·push·PR은 실행하지 않았다.

## 2026-12-01 — Cloudflare Worker 전환: 동기화·배포·서비스 내 에이전트

### 사람의 지시와 확인

- 로컬 브리지 중심 구조를 벗어나, 휴대폰에서도 쓸 수 있도록 서버 동기화와 HTTPS 배포를 요청받았다.
- 커스텀 도메인 `logfit.jiheylab.com` 사용을 확인받았다.
- 아바타 디자인은 미리보기 페이지를 만들어 사람이 보고 고르는 방식으로 진행했다("통통하고 귀엽게"는 사람의 피드백).

### 에이전트 작업

1. Cloudflare Worker `logfit-sync`를 추가했다: KV 기반 기록·일정 동기화, `x-logfit-token` 인증 (`975a6fb`).
2. Worker 정적 서빙 + 커스텀 도메인으로 PWA를 배포했다 (`4bb0266`).
3. 서비스 내 AI 에이전트를 추가했다: 자연어 기록 파싱(`/api/agent/parse`)과 대화형 코치(`/api/agent/coach`), Claude `claude-opus-5-5` + 구조화 출력 (`04bc553`).
4. 대시보드·데일리 제안에 Open-Meteo 날씨 조회를 실제로 연결했다 (`2bc3af0`).
5. 아바타 성장·베네핏 시스템을 추가했다 (`9af038f`, `cfe0588`, `df2a191`).

### 시크릿 관리

- `ANTHROPIC_API_KEY`, `SYNC_TOKEN`은 wrangler secret으로만 등록했다. 공개 저장소에는 어떤 키·토큰도 커밋하지 않았다 (`02759ca`에서 wrangler 로컬 캐시도 제외).

### 검증

- `node --test tests/` 전체 PASS, `wrangler deploy` 번들링 성공, `/api/health`·파싱·코치 라이브 curl 응답 확인.

## 2026-12-02 — 주간 리포트와 모바일 PWA 안정화 (b8–b12)

### 사람의 지시와 확인

- 실제 iPhone에서 탭 전환이 되지 않는 문제를 사람이 발견해 보고했다. 에이전트는 원인 가설을 단계적으로 배포하며(버전 눈썹 bNN 도입) 사람이 각 빌드에서 재현 여부를 확인해 주는 방식으로 좁혔다.

### 에이전트 작업

1. 주간 회고 리포트를 추가했다: 일요일 크론 + 앱 카드 표시 (`971c438`).
2. 배포 버전이 바뀌면 PWA가 스스로 새로고침하도록 `version.txt` 체크를 추가했다 (`69c5588`) — 이후 모든 수정이 1분 내 기기에 반영되는 운영 기반.
3. iPhone 탭 문제를 해결했다: 탭 바인딩 순서 이동 + 오류 격리 + 화면 오류 리포터 (`1a1eb6d`), touchend 폴백 (`edf29b9`), 합성 click 보정 (`9dab8ac`).

### 발견한 오류와 수정 과정

- **텔레그램 라우터가 스크립트 블록을 순서로 찾아 리팩토링에 깨짐**: 내용 기반 탐색으로 수정 (`89b6aed`). 회귀 테스트 추가.

### 검증

- 각 배포마다 version.txt로 빌드 해시 확인, 사람이 실기기에서 탭 동작을 확인했다. 전체 테스트 PASS.

## 2026-12-03 — 홈 AI 제안 카드와 아침 푸시 (b13–b19)

### 에이전트 작업

1. 홈 코칭 카드에 날씨 기반 "AI 오늘 운동 제안"을 추가했다 (`be9245c`). 제안은 날짜별로 KV에 캐시해 기기 간 동일하게 보이고 LLM 호출을 아낀다.
2. "계획에 등록" 버튼으로 제안을 한 번에 계획으로 전환 (`c1c9447`).
3. 매일 05:30 KST 크론이 제안을 생성하고 Web Push로 발송 (`a014da3`). iOS 알림 클릭 오류('has redirections')는 알림 URL을 `./`로 고정해 수정 (`57977c1`).
4. 생활 패턴(가능 시간대)을 프로필로 받아 제안에 반영 (`d971020`).
5. 오늘 계획을 탭 한 번으로 완료 처리 (`3aff428`).

### 사람 확인·수정 구분

- 제안은 어디까지나 제안이다: 계획 등록·완료 처리는 모두 사람이 버튼을 눌러야 일어난다. 에이전트가 기록을 임의로 만들지 않는다.

### 검증

- 크론 수동 트리거로 푸시 수신을 실기기에서 확인, 전체 테스트 PASS.

## 2026-12-04 — 사진 입력 개선과 배포 스모크 체크 (b20–b22)

### 에이전트 작업

1. 사진 입력에서 `capture` 속성을 제거해 카메라 강제 대신 앨범 선택을 가능하게 했고 (`76ea03d`), 테스트를 새 사양으로 갱신했다 (`627b564`).
2. 사진 OCR(운동 앱 스크린샷 → 시간 추출)의 저장 경로에 로컬 폴백을 추가해 폰에서도 저장되게 했다 (`2c4d11b`). OCR 결과는 항상 확인 카드를 거쳐 저장된다.
3. 매일 07:00 배포 스모크 체크 스크립트를 추가했다 (`766fc60`): version.txt·/api/health를 점검한다.

### 검증

- 사람이 실기기에서 앨범 선택 → OCR → 확인 → 저장 흐름을 확인했다. 전체 테스트 PASS.

## 2026-12-05 — 기록 관리, 서버 동기화 모드, '오늘 운동, 그대로 할까요?' 3단계 (b23–b34)

이날은 기능 3단계와, **실사용으로 사람이 발견한 동기화 버그 3건**의 수정이 함께 진행됐다.

### 사람의 지시와 확인

- "오늘 운동, 그대로 할까요?" 기능을 3단계로 나눠 각 단계마다 사람이 "n단계 진행"으로 승인한 뒤 구현했다.
- 동기화 버그 3건(아래)은 모두 사람이 실사용 중 증상을 보고했고, 에이전트가 원인을 추적해 수정했다.
- 패턴 학습의 프로필 저장은 "에이전트가 묻고 사람이 승인해야 저장"하는 설계로 확인받았다.

### 에이전트 작업 — 기능

1. **기록 수정·삭제·복원 UI** (`4be6d38`, `3585fe2`): 삭제는 soft delete(`deleted`+`deleted_at`)로 복원 가능하고, 계획-기록 상태가 연동된다. 주간 그리드 복수 계획 표시 개선 (`186e05d`~`07c4e25`).
2. **서버 동기화 모드** (`f598f60`, b28): 토큰이 설정된 브라우저는 로컬 브리지 대신 서버 데이터를 사용한다.
3. **1단계** (`531f9a5`, b29): 아침 제안에 3버튼 응답(그대로/짧게/쉬래요) — 그대로는 계획 등록, 짧게는 시간 절반(15분 하한), 쉬기는 휴식 기록. 응답은 `/api/suggest/respond`로 서버에 기록(같은 날은 마지막 응답만 유지 = 멱등). 저녁 21:30 확인 크론(LLM 미사용)과 주간 리포트의 응답 지표 추가.
4. **2단계** (`6c375ae`, b32): "오늘 가능한 시간이 달라요"에 분을 입력하면 캐시를 우회해 그 제약으로 재제안. 제안마다 이유 한 줄(`reason_line`)을 생성하고, 어제의 응답(예: 쉬었음)을 프롬프트에 넣어 다음 제안에 반영.
5. **3단계** (`ecd149e`, b34): 최근 2주 "짧게" 3회 이상이면 "짧은 버전을 기본으로 할까요?"라고 질문을 먼저 띄우고, 사람이 승인한 경우에만 프로필에 한 줄을 추가한다. 거절하면 다시 묻지 않는다.

### 발견한 오류와 수정 과정 (모두 사람의 실사용 보고로 발견)

#### 오류 1: 웹에서 올린 기록이 주간에 반영되지 않음 (b30, `cb18e3b`)

- 증상 보고: "오늘 운동한 기록은 웹에서 업로드했는데 주간에 반영이 안 되고 있어."
- 원인: 저장 경로가 동기화 모드 여부와 무관하게 로컬 브리지에 먼저 POST했다. b28은 읽기 경로만 고쳤고 쓰기 경로가 남아 있었다. 기록 2건이 브리지 state.json에 고립돼 있었다.
- 수정: `bridgeSave()` 헬퍼로 6개 저장 경로를 통일 — 동기화 모드면 브리지를 건너뛰고 로컬 저장+서버 push로 간다. 고립된 기록 2건은 서버로 복구했다.

#### 오류 2: 첫 로드에 브리지 화면이 번쩍이고 서버 화면으로 바뀜 (b31, `4a32ae0`)

- 증상 보고: 스크린샷 2장과 "첫 번째 화면이 보였다가 두 번째 화면으로 넘어가는 이유는 뭘까?"
- 원인: 첫 `load()`가 동기화 IIFE가 `logfitSyncReady`를 정의하기 전에 실행돼 항상 브리지 분기를 탔다(초기화 순서 경쟁).
- 수정: `syncConfigured()`가 localStorage의 토큰 존재를 직접 읽어 첫 렌더부터 서버 모드로 분기.

#### 오류 3: 웹에서 지운 휴식 기록이 휴대폰에서 되살아남 (b33, `d1083d4`)

- 증상 보고: "웹에서 휴식을 삭제했는데 앱엔 휴식이 남아 있어."
- 원인 두 가지: (a) 서버 병합이 마지막 push 승리여서 휴대폰의 묵은 `deleted: false` 복사본이 서버의 삭제를 덮어썼다. (b) 휴대폰은 세션당 한 번만 pull해서 웹의 변경을 영영 못 봤다.
- 수정: 모든 기록·일정 변이에 `updated_at` 타임스탬프를 찍고, 서버 병합을 "나중 수정이 승리"로 교체(타임스탬프 없는 옛 복사본은 가장 오래된 것으로 취급해 삭제를 못 되살리게). 클라이언트는 60초마다 재pull. 사람이 지웠던 기록은 서버에서 삭제 상태로 재적용해 의도를 복원했다.

### 검증

- 배포 전마다: Node vm 시뮬레이션(스크립트 블록 추출 + localStorage/document 스텁으로 저장·응답·병합 시나리오 검사), 8개 스크립트 블록 전체 문법 검사, `node --test tests/` 43개 PASS.
- b33 병합은 5개 시나리오(삭제 vs 묵은 복사본, 쌍방 수정, 타임스탬프 없음 등) 시뮬레이션으로 검증.
- 배포 후마다 `version.txt`로 라이브 해시 확인, 라이브 curl로 응답 기록·제약 재제안(20분 입력 → 20분 요가 제안 + 어제 응답을 언급하는 reason_line)을 확인했다.
- 각 단계는 커밋 후 즉시 배포했고, 사람이 실기기에서 확인했다.


## 2026-12-06 — 응답·기록 모순 수정과 같은 류 전수 QA (b36–b37)

### 사람의 지시와 확인

- 사람이 아침 제안 카드의 오류를 발견해 보고했다: "어제 쉬지 않았는데 AI 제안에 왜 어제 쉬었다고 나오냐?"
- 수정 승인 후, "이런 케이스가 더 없는지 QA를 전체 진행"하도록 지시받았다.

### 발견한 오류와 수정 과정

#### 오류: 버튼 응답이 실제 기록과 어긋나면 AI가 응답을 사실로 말함 (b36, `768d815`)

- 증상: 12/5에 "쉬래요" 버튼을 눌렀지만 실제로는 PT로 근력 95분을 기록했는데, 12/6 아침 제안이 "어제 푹 쉬셨으니"라고 말했다.
- 원인: 제안 프롬프트가 yesterday_response(버튼 응답)를 그대로 받아 reason_line에 연결했고, 같은 입력의 실제 기록과 모순돼도 응답 쪽을 우선했다.
- 수정: 어제·최근 응답을 당일 완료 운동 기록과 대조하는 보정을 추가했다 — '쉬래요'인데 완료 기록이 있으면 "쉬겠다고 답했지만 실제로는 운동함(총 N분)", '그대로/짧게'인데 기록이 없으면 "답했지만 완료 기록 없음"으로 전달. 프롬프트에 "실제로 운동한 날을 쉬었다고 말하지 않는다"는 기록 우선 원칙을 명시했다.
- 검증: 5가지 조합 시뮬레이션 PASS. 배포 후 오늘 제안을 재생성해 reason_line이 "어제 쉬겠다고 하셨지만 실제로는 95분 운동하셨으니…"로 바로잡힘을 라이브로 확인했다.
- 교훈: 에이전트는 사용자의 선언(버튼 응답)과 사용자의 행동 기록이 어긋나면 행동 기록을 사실로 삼아야 한다.

#### 같은 류 전수 QA — 추가 발견 4건 수정 (b37)

"응답·계획·기록이 어긋날 때 어느 쪽을 사실로 쓰는가" 관점으로 worker 3개 파일과 클라이언트 카드 로직을 전수 점검했다.

1. **아침 제안이 이미 끝난 계획을 응원**: todayPlans가 completed·skipped 계획까지 포함해, 완료했거나 "못 했어요"로 넘긴 계획을 하라고 권할 수 있었다. → '예정' 상태만 포함.
2. **저녁 확인 푸시의 모순**: 오늘 운동을 이미 기록한 사람에게도 계획이 '예정'이면 "했나요?" 푸시가 갔다. → 당일 완료 운동 기록이 있으면 발송 생략.
3. **주간 리포트가 "쉰 날"을 오판**: rest_chosen만 전달돼 쉬겠다고 답하고 운동한 날을 리포트가 "쉰 날"로 쓸 수 있었다. → rest_but_exercised 지표 추가 + "실제 기록이 항상 응답보다 사실" 노트.
4. **시각 없는 계획이 리포트에서 누락**: weekPlans가 planned_start_at 필수여서 plan_date만 있는 계획이 "계획 대비 실제"에서 빠졌다. → plan_date 폴백.
- 보너스: 주간 러닝 집계가 exercise_type만 검사해 item에 "러닝"이 적힌 기록을 놓침 → 이름·원문까지 검사.
- 점검 후 정상 확인: 클라이언트 응답 상태는 제안 날짜와 대조(`saved.date === s.date`)하므로 어제 응답이 오늘 카드에 남지 않는다. 멱등 처리·계획-기록 연동도 이상 없음.
- 알려진 한계(미수정): 응답 상태(RESP_KEY)는 기기 로컬이라, 휴대폰에서 응답해도 웹 카드에는 버튼이 다시 보일 수 있다. 서버가 같은 날짜 응답을 마지막 것만 유지하므로 데이터는 안전하다.

### 검증

- 3개 worker 파일 ESM 문법 검사 PASS, 수정 5건 각각 시뮬레이션 PASS, 전체 `node --test tests/` 47개 PASS.
- 배포 후 version.txt 해시 일치 확인.
