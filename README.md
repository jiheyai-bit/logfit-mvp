# LogFit 2.0 — 개인 Wellness Agent

LogFit은 한국어 자연어로 운동·식사·휴식을 기록하고, **매일 아침 그날의 날씨·최근 기록·사용자 응답 패턴을 반영한 운동 제안을 푸시로 보내는** 개인 웰니스 에이전트 PWA입니다.

- **라이브 데모**: https://logfit.jiheylab.com (화면 하단 눈썹의 `bNN`이 배포 버전)
- 프런트엔드: 정적 단일 파일 PWA (`index.html` + `service-worker.js`)
- 백엔드: Cloudflare Worker (`worker/`) — 기기 간 동기화(KV), Claude 에이전트 API, Web Push, 크론
- 이 저장소의 모든 예시·픽스처는 **합성 데이터**입니다. 개인 건강 기록, 시크릿, 토큰, API 키를 커밋하지 마세요.

## 에이전트가 하는 일

하루 한 사이클:

1. **아침 05:30 (KST)** — 크론이 날씨, 최근 7일 기록, 사용자 프로필(운동 선호), **어제의 제안 응답**을 모아 Claude(`claude-opus-5-5`)에게 오늘 운동 제안을 생성시키고 푸시로 보냅니다. 제안에는 "왜 이 제안인지" 이유 한 줄(`reason_line`)이 붙습니다.
2. **사용자 응답** — 홈 카드에서 3버튼으로 응답합니다: **그대로 할게요**(계획 등록) / **짧게 할게요**(시간 절반, 15분 하한) / **오늘은 쉴래요**(휴식 기록). 응답은 서버에 기록되어 다음 제안과 주간 리포트의 지표가 됩니다.
3. **당일 제약 재제안** — "⏱ 오늘 가능한 시간이 달라요"에 분(10–180)을 입력하면 그 시간 안에 맞는 대안을 즉시 다시 제안합니다.
4. **패턴 학습(확인 후 저장)** — 최근 2주에 "짧게"를 3회 이상 고르면 "앞으로 짧은 버전을 기본으로 제안할까요?"라고 **먼저 물어보고**, 사용자가 승인한 경우에만 프로필에 저장합니다. 에이전트가 임의로 프로필을 바꾸지 않습니다.
5. **저녁 21:30** — 오늘 계획이 아직 '예정'이면 완료 여부를 묻는 확인 푸시를 보냅니다(LLM 미사용, 결정적 로직). 완료는 탭 한 번, 못 했으면 「못 했어요」로 기록합니다.
6. **일요일 20:30** — 주간 회고 리포트를 생성합니다. 제안 대비 수락·변경·휴식 응답 지표가 포함됩니다.

그 밖에: 자연어 문장 파싱(식사·운동·휴식 분리, 불확실 표현은 확인 요청), 사진(스크린샷) OCR로 운동 시간 추출 → 확인 → 저장, 대화형 AI 코치, 기록 수정·삭제·복원, 주간 그리드.

### 안전장치 (실패 방지 설계)

- **확인 전 저장 없음**: 파싱·OCR 결과는 항상 확인 카드를 거쳐야 저장됩니다. "할게"라는 말만으로 완료가 기록되지 않습니다.
- **멱등 응답**: 같은 날짜의 제안 응답은 마지막 것만 유지(서버 dedupe). 응답한 날은 버튼이 다시 나타나지 않습니다.
- **삭제가 되살아나지 않는 동기화**: 레코드별 `updated_at` 타임스탬프 병합(나중 수정이 승리) + 60초 주기 재pull로, 한 기기에서 지운 기록을 다른 기기의 묵은 복사본이 복구하지 못합니다.

## 저장소 구조

```
index.html            # 앱 전체 (단일 파일 PWA)
service-worker.js     # 오프라인 캐시 + 푸시 수신
worker/               # Cloudflare Worker: 동기화·에이전트·푸시·크론
  src/index.js        #   라우팅, KV 병합, 저녁 확인 크론
  src/agent.js        #   Claude 호출: 파싱·코치·오늘 제안
  src/report.js       #   주간 리포트 생성
  src/push.js         #   Web Push (VAPID)
  build.sh            #   PWA 파일을 public/으로 복사 + version.txt 생성
scripts/logfit-bridge.js  # 로컬 개발용 브리지 (서버 동기화 미설정 시 폴백, 선택)
tests/                # node --test 회귀 테스트 (43개)
docs/                 # 검증 증거, 발표 자료
AGENT_LOG.md          # 에이전트 작업 기록: 사람 지시·AI 판단·확인·오류와 수정
```

## 재현 절차 (평가자용)

패키지 설치가 필요 없습니다. 저장소 루트에서:

```bash
node --test tests/
```

43개 테스트가 모두 통과해야 합니다 (`pass 43 / fail 0`).

프런트엔드만 보려면 `index.html`을 정적 서버로 열면 됩니다(동기화 토큰 미설정 시 로컬 localStorage 모드로 동작). 데이터는 브라우저 `localStorage`(`logfit.records.v1`, `logfit.schedules.v1`, `logfit.profile.v1`)에 저장되며, 사이트 데이터 삭제로 초기화됩니다.

## 직접 설치해 보기

본인 Cloudflare 계정에 배포해 전체 기능을 써보려면 [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md)를 따라 하세요 (5분 로컬 체험 / 30분 풀 배포 두 가지 경로).

## Worker 배포 (자기 환경에 올릴 때)

```bash
cd worker
npx wrangler login
npx wrangler kv namespace create LOGFIT_KV      # 출력된 id를 wrangler.toml에 기입
npx wrangler secret put SYNC_TOKEN              # 동기화 토큰 (앱 설정 탭과 동일 값)
npx wrangler secret put ANTHROPIC_API_KEY       # Claude API 키 (에이전트 기능)
npx wrangler secret put VAPID_PRIVATE_KEY       # Web Push 비공개키 (공개키는 wrangler.toml)
./build.sh && npx wrangler deploy
```

코드 수정 후 재배포는 항상 `./build.sh && npx wrangler deploy` (build.sh가 git 해시를 `version.txt`에 기록해 설치된 PWA가 1분 내 자동 새로고침됩니다).

모든 시크릿은 wrangler secret으로만 관리하며 저장소에는 어떤 키·토큰도 포함되지 않습니다.

## 한계

의료 소프트웨어가 아닙니다. 불확실한 날짜·완료 상태는 추론하지 않고 사용자 확인을 요구합니다. 날씨는 Open-Meteo 기준이며, 제안은 참고용입니다.
