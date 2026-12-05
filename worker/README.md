# logfit-sync Worker

LogFit PWA의 백엔드입니다. 정적 PWA 서빙(커스텀 도메인 `logfit.jiheylab.com`),
기기 간 동기화(KV), Claude 에이전트 API, Web Push, 크론을 한 Worker에서 처리합니다.

## 엔드포인트

`/api/health`를 제외한 모든 경로는 `x-logfit-token` 헤더가 `SYNC_TOKEN` 시크릿과 일치해야 합니다.

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/health` | 상태 확인 (인증 불필요) |
| GET | `/api/records` | 서버에 저장된 기록·일정·프로필 조회 |
| POST | `/api/records` | 로컬 상태 업로드 → 병합된 전체 상태 반환 |
| POST | `/api/agent/parse` | 자연어 문장 → 기록 후보 파싱 (Claude) |
| POST | `/api/agent/coach` | 대화형 코치 답변 (Claude) |
| POST | `/api/agent/suggest` | 오늘 운동 제안 (Claude, 날짜별 캐시; `constraint_min`으로 당일 제약 재제안) |
| POST | `/api/suggest/respond` | 제안 응답 기록 (`keep`/`short`/`rest`, 같은 날은 마지막 응답만 유지) |
| POST | `/api/report/latest` | 최신 주간 리포트 조회 |
| POST | `/api/report/run` | 주간 리포트 즉시 생성 |
| POST | `/api/push/subscribe` · `/unsubscribe` · `/test` | Web Push 구독 관리·테스트 |

병합은 id 기준 union에 **레코드별 `updated_at` 타임스탬프 비교(나중 수정이 승리)**를 적용합니다.
한 기기에서 삭제(`deleted: true` + `deleted_at`)한 기록을 다른 기기의 묵은 복사본이
되살리지 못합니다. 타임스탬프가 없는 옛 복사본은 가장 오래된 것으로 취급합니다.

## 크론 (wrangler.toml)

| UTC | KST | 동작 |
| --- | --- | --- |
| `30 20 * * *` | 매일 05:30 | 아침 운동 제안 생성 + 푸시 |
| `30 12 * * *` | 매일 21:30 | 저녁 확인: 오늘 계획이 '예정'이면 완료 여부 푸시 (LLM 미사용) |
| `30 11 * * SUN` | 일요일 20:30 | 주간 회고 리포트 생성 |

## 배포 절차 (최초 1회)

```bash
cd worker
npx wrangler login                           # 브라우저로 Cloudflare 로그인
npx wrangler kv namespace create LOGFIT_KV   # 출력된 id를 wrangler.toml에 기입
npx wrangler secret put SYNC_TOKEN           # 동기화 토큰 (앱 설정 탭과 동일 값)
npx wrangler secret put ANTHROPIC_API_KEY    # Claude API 키 (에이전트 기능)
npx wrangler secret put VAPID_PRIVATE_KEY    # Web Push 비공개키 (공개키는 wrangler.toml의 VAPID_PUBLIC_KEY)
./build.sh && npx wrangler deploy
```

배포 후 Worker 주소(또는 커스텀 도메인)와 토큰을 앱 설정 탭 → "서버 동기화"에 입력하면 됩니다.

코드 수정 후 재배포는 항상 `./build.sh && npx wrangler deploy`를 사용하세요.
`build.sh`가 저장소 루트의 PWA 파일을 `public/`으로 복사하고 git 해시를
`version.txt`에 기록해, 설치된 PWA가 1분 내 자동 새로고침됩니다.

시크릿은 wrangler secret으로만 관리합니다. 저장소에 키·토큰을 커밋하지 마세요.
