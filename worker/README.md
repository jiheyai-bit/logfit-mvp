# logfit-sync Worker

LogFit PWA의 사용기록(`logfit.records.v1`)과 일정(`logfit.schedules.v1`)을
Cloudflare KV에 동기화하는 API입니다.

## 엔드포인트

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/health` | 상태 확인 (인증 불필요) |
| GET | `/api/records` | 서버에 저장된 기록·일정 조회 |
| POST | `/api/records` | 로컬 기록·일정 업로드 → 병합된 전체 상태 반환 |

`GET/POST /api/records`는 `x-logfit-token` 헤더가 `SYNC_TOKEN` 시크릿과
일치해야 합니다. 병합은 id 기준 union이라 **삭제는 전파되지 않습니다**(MVP 제한).

## 배포 절차 (최초 1회)

```bash
cd worker
npx wrangler login                      # 브라우저로 Cloudflare 로그인
npx wrangler kv namespace create LOGFIT_KV   # 출력된 id를 wrangler.toml에 기입
npx wrangler secret put SYNC_TOKEN      # 동기화 토큰 입력 (앱 설정 탭과 동일 값)
npx wrangler deploy
```

배포 후 출력되는 `https://logfit-sync.<계정>.workers.dev` 주소와 토큰을
앱 설정 탭 → "서버 동기화"에 입력하면 됩니다.

코드 수정 후 재배포는 `npx wrangler deploy`만 다시 실행하면 됩니다.
