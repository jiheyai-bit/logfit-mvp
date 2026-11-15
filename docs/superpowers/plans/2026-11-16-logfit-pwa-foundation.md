# LogFit PWA Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 LogFit 웹 MVP를 Android·iPhone에서 설치 가능한 PWA의 최소 기반으로 확장한다.

**Architecture:** 현재의 단일 `index.html`과 기존 LocalStorage·LogFit bridge 구조를 유지한다. 설치 정보는 `manifest.webmanifest`에, 오프라인 정적 자원 캐시는 `service-worker.js`에 분리한다. 운동 파서·기록 저장·날씨 추천 로직은 이번 작업에서 변경하지 않는다.

**Tech Stack:** HTML, JSON Web App Manifest, Service Worker Cache API, vanilla JavaScript, Node.js 테스트 스크립트.

**Spec:** `docs/superpowers/specs/2026-11-12-logfit-pwa-voice-readfit-design-review.md` 및 승인된 LogFit-선행 모바일 개발 순서.

## Global Constraints

- 기존 `index.html`의 LogFit 기록·확인·저장 동작을 보존한다.
- PWA는 Android와 iPhone의 모바일 브라우저에서 설치 가능한 정적 앱으로 시작한다.
- 네트워크가 없어도 앱 셸과 안내 화면은 열리게 하되, bridge 기반 추천·동기화 결과를 꾸며내지 않는다.
- 운동·식사·휴식 기록 문장을 파일이나 일반 메모리에 저장하지 않는다.
- 기존 작업 트리의 변경 파일은 덮어쓰거나 정리하지 않는다.
- 이번 단계에서는 음성인식, OCR, 날씨 추천, 근력 루틴 로직을 새로 구현하지 않는다.
- 커밋은 사용자 확인 이후에만 실행한다.

## Review Focus

- `file://`로 열었을 때 Service Worker가 조용히 실패해도 일반 웹앱 사용이 유지되는지 테스트한다.
- 캐시된 앱 셸이 오래된 `index.html`을 계속 제공하지 않도록 캐시 버전과 갱신 경로를 테스트한다.
- bridge가 꺼진 오프라인 상태에서 가짜 운동 기록·추천을 화면에 표시하지 않는지 확인한다.
- PWA manifest의 아이콘 경로가 없는 상태에서 설치가 실패하지 않는지 확인한다.
- 모바일 가로 폭 390px에서 manifest 추가가 기존 입력창·사진 버튼을 밀어내지 않는지 브라우저에서 확인한다.

---

### Task 1: PWA manifest와 앱 메타데이터 추가

**Files:**
- Create: `manifest.webmanifest`
- Create: `assets/icons/icon-192.png`
- Create: `assets/icons/icon-512.png`
- Modify: `index.html`의 `<head>`
- Test: `tests/logfit-pwa.test.js`

**Interfaces:**
- Produces: `manifest.webmanifest` with `name`, `short_name`, `start_url`, `display`, `background_color`, `theme_color`, and two PNG icons.
- `index.html` consumes the manifest through `<link rel="manifest" href="manifest.webmanifest">` and exposes a mobile viewport plus theme color.

- [ ] **Step 1: Write the failing manifest test**

`tests/logfit-pwa.test.js`에서 다음을 검사한다.

- `manifest.webmanifest`가 JSON으로 읽힌다.
- `short_name`이 `LogFit`이다.
- `start_url`이 `./`이다.
- `display`가 `standalone`이다.
- 192px·512px 아이콘 항목이 존재한다.
- `index.html`에 manifest 링크와 `theme-color`가 있다.

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `node tests/logfit-pwa.test.js`
Expected: FAIL because the manifest and link are not present.

- [ ] **Step 3: Implement the manifest and metadata**

`manifest.webmanifest`에 LogFit 앱 이름, `start_url: "./"`, `display: "standalone"`, 현재 화면과 맞는 테마 색상, 192px·512px PNG 아이콘을 추가한다. `index.html`의 `<head>`에는 manifest 링크, `theme-color`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-title`을 추가한다. 아이콘은 실제로 읽히는 최소 PNG 파일로 만든다.

- [ ] **Step 4: Run the focused test to verify it passes**

Run: `node tests/logfit-pwa.test.js`
Expected: PASS.

- [ ] **Step 5: Run syntax and diff checks**

Run: `node --check tests/logfit-pwa.test.js && git diff --check`
Expected: exit code 0.

### Task 2: 정적 앱 셸 Service Worker 추가

**Files:**
- Create: `service-worker.js`
- Modify: `index.html`의 마지막 스크립트 영역
- Modify: `tests/logfit-pwa.test.js`

**Interfaces:**
- `service-worker.js` owns `install`, `activate`, and `fetch` handlers.
- The page registers the worker only when `navigator.serviceWorker` exists and does not treat registration failure as a data-save success.

- [ ] **Step 1: Extend the failing test**

`tests/logfit-pwa.test.js`에 다음 검사를 추가한다.

- `service-worker.js`가 존재한다.
- 캐시 이름에 버전 문자열이 있다.
- `install`, `activate`, `fetch` 이벤트 리스너가 있다.
- `index.html`에 `navigator.serviceWorker.register('./service-worker.js')`가 있다.
- 기존 bridge fetch와 기록 저장 코드가 그대로 남아 있다.

- [ ] **Step 2: Run the focused test to verify the new assertions fail**

Run: `node tests/logfit-pwa.test.js`
Expected: FAIL on missing Service Worker and registration.

- [ ] **Step 3: Implement the minimal Service Worker**

`service-worker.js`에서 현재 앱 셸(`./`, `./index.html`, `./manifest.webmanifest`, `./assets/icons/icon-192.png`, `./assets/icons/icon-512.png`)을 버전 캐시에 저장한다. `activate`에서 이전 `logfit-shell-*` 캐시를 삭제한다. `fetch`는 GET 요청만 처리하고, 캐시 우선 앱 셸 요청과 네트워크 우선 외부/bridge 요청을 구분한다. 네트워크 실패 시 캐시에 있는 정적 자원만 반환하고, API 요청에는 가짜 JSON을 반환하지 않는다.

- [ ] **Step 4: Register the worker defensively**

`index.html`의 기존 초기화 코드에 Service Worker 지원 여부를 확인하는 등록 코드를 추가한다. 등록 오류는 콘솔 경고만 남기고 기존 웹앱의 입력·저장 흐름을 중단하지 않는다.

- [ ] **Step 5: Run the focused test to verify it passes**

Run: `node tests/logfit-pwa.test.js`
Expected: PASS.

- [ ] **Step 6: Run the existing regression suite**

Run: `for f in tests/*.test.js; do node "$f"; done`
Expected: all existing tests and the PWA test pass.

### Task 3: 브라우저에서 PWA 기반 검증

**Files:**
- Modify: `docs/verification-results.md` only if the user later approves durable evidence capture.

**Interfaces:**
- Verification consumes the static app over HTTP; it does not alter runtime records.

- [ ] **Step 1: Serve the repository over HTTP**

Run a local static server from `/home/jhkim/logfit-mvp`. Do not use `file://` for Service Worker verification.

- [ ] **Step 2: Verify the manifest and worker in a real browser**

Open the page at 390px width and verify:

- manifest is loaded;
- Service Worker is registered and activated;
- app shell remains visible after a reload;
- existing text input and photo input remain visible;
- no horizontal overflow occurs.

- [ ] **Step 3: Verify offline behavior without inventing data**

After the app shell is cached, disable network and reload. Confirm the shell loads, while bridge-dependent data is shown as unavailable or remains at its last real state; no fabricated record or recommendation appears.

- [ ] **Step 4: Report the browser result and wait for user visual confirmation**

Do not commit this phase immediately after automated tests. Ask the user to inspect the mobile browser screen first.
