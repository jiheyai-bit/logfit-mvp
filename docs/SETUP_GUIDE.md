# LogFit 직접 설치 가이드 (테스터용)

LogFit을 본인 계정으로 배포해 직접 써볼 수 있는 가이드입니다. 두 가지 방법이 있어요 —
가볍게 체험만 하려면 ①, AI 제안·푸시 알림까지 전부 쓰려면 ②를 따라 하세요.

> 이 저장소에는 비밀키가 전혀 없습니다. 아래에서 만드는 토큰·API 키는 전부 본인 것이고,
> 데이터도 본인 Cloudflare 계정에만 저장됩니다. 절대 토큰이나 API 키를 저장소에 커밋하지 마세요.

---

## ① 5분 체험 — 설치 없이 로컬에서 (AI 기능 제외)

서버 없이도 기록·주간 그리드·아바타는 동작합니다 (데이터는 브라우저 localStorage에만 저장).

```bash
git clone https://github.com/jiheyai-bit/logfit-mvp.git
cd logfit-mvp
npx serve .
```

브라우저에서 `http://localhost:3000` 접속 → 입력창에
`오늘 점심 김치찌개, 저녁 요가 40분 했어` 같은 문장을 넣어 보세요.
(AI 파싱 대신 내장 파서가 동작하고, AI 제안 카드·푸시·동기화는 이 모드에선 비활성입니다.)

테스트 실행: 저장소 루트에서 `node --test tests/` — 47개 전부 통과해야 정상입니다.

---

## ② 풀 배포 — 내 Cloudflare 계정에 올리기 (약 30분)

AI 아침 제안, 3버튼 응답, 저녁 확인 푸시, 주간 리포트, 기기 간 동기화까지 전부 동작합니다.

### 준비물

- [Cloudflare 계정](https://dash.cloudflare.com/sign-up) (무료 플랜이면 충분)
- [Anthropic API 키](https://console.anthropic.com/) (AI 기능용 — 사용한 만큼 과금, 1인 사용 기준 하루 1~2회 호출)
- Node.js 18 이상

### 1. 저장소 받기

```bash
git clone https://github.com/jiheyai-bit/logfit-mvp.git
cd logfit-mvp/worker
npm install
```

### 2. Cloudflare 로그인 + KV 만들기

```bash
npx wrangler login
npx wrangler kv namespace create LOGFIT_KV
```

출력에 나오는 `id = "..."` 값을 복사하세요.

### 3. wrangler.toml 수정 (3곳)

`worker/wrangler.toml`을 열어:

1. `[[kv_namespaces]]`의 `id`를 **방금 복사한 본인 KV id로 교체**
2. 커스텀 도메인이 없을 테니 `workers_dev = false`를 `workers_dev = true`로 바꾸고, `routes = [...]` 블록(2줄)을 **삭제**
3. `VAPID_PUBLIC_KEY`를 본인 키로 교체 — 키 쌍은 이렇게 생성:

```bash
npx web-push generate-vapid-keys
```

출력된 **Public Key**를 wrangler.toml의 `VAPID_PUBLIC_KEY`에 붙여넣으세요.
(같은 공개키를 `index.html`에서 `VAPID_PUBLIC_KEY` 변수를 찾아 한 곳 더 교체해야 푸시 구독이 됩니다.)
**Private Key**는 다음 단계의 시크릿으로만 쓰고 어디에도 적어 두지 마세요.

### 4. 시크릿 3개 등록

```bash
npx wrangler secret put SYNC_TOKEN          # 아무 긴 문자열 (앱 설정에 넣을 내 동기화 암호)
npx wrangler secret put ANTHROPIC_API_KEY   # Anthropic 콘솔에서 발급한 키
npx wrangler secret put VAPID_PRIVATE_KEY   # 위에서 생성한 Private Key
```

### 5. 배포

```bash
./build.sh && npx wrangler deploy
```

성공하면 `https://logfit-sync.<내계정>.workers.dev` 주소가 나옵니다. 끝!

### 6. 앱에서 연결

1. 배포된 주소를 휴대폰 브라우저로 열기
2. **설정 탭 → 서버 동기화**에 4번에서 정한 `SYNC_TOKEN` 값 입력
3. (iPhone) Safari 공유 버튼 → **홈 화면에 추가** → 홈에서 앱처럼 실행
4. 설정에서 **알림 켜기** → 다음 날 아침 5:30에 AI 운동 제안 푸시가 옵니다

### 확인 체크리스트

| 확인 | 방법 |
|---|---|
| 서버 살아있나 | `curl https://<내주소>/api/health` → `{"ok":true}` |
| 버전 배포됐나 | `curl https://<내주소>/version.txt` → git 해시 |
| AI 제안 나오나 | 홈 카드에 "AI 오늘 제안"이 뜨는지 (첫 로드 시 몇 초 걸림) |
| 동기화 되나 | 폰에서 기록 → PC 브라우저(같은 토큰)에서 1분 내 보이는지 |

---

## 자주 걸리는 것

- **AI 카드가 안 떠요** → `ANTHROPIC_API_KEY` 시크릿 누락이 대부분. `npx wrangler secret list`로 3개가 다 있는지 확인.
- **푸시가 안 와요** → iPhone은 반드시 "홈 화면에 추가"한 앱에서만 푸시가 됩니다(Safari 탭에선 안 옴). VAPID 공개키를 wrangler.toml과 index.html **두 곳** 다 바꿨는지도 확인.
- **날씨가 우리 동네가 아니에요** → 현재 좌표가 서울(여의도)로 고정돼 있습니다. `worker/src/agent.js`의 `fetchWeather` 안 `latitude/longitude`를 본인 지역으로 바꾸고 재배포하세요.
- **비용이 걱정돼요** → Cloudflare는 무료 티어로 충분하고, Claude API는 아침 제안 1회/일 + 주간 리포트 1회/주만 호출합니다. 재제안(시간 제약·저녁 변경)을 누를 때만 추가 1회씩.

문제가 있으면 GitHub 이슈로 남겨 주세요.
