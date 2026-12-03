'use strict';
// LogFit 배포 스모크 체크 (결정적, LLM 미사용).
// 성공 시 stdout 없음(크론 침묵), 실패 시 실패 항목을 출력하고 exit 1.
// --verbose: 성공해도 전체 결과 출력.
//
// Hermes 크론(--no-agent)에서 매일 실행되어 실패 시에만 텔레그램으로 전달된다.

const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = process.env.LOGFIT_BASE_URL || 'https://logfit.jiheylab.com';
const TOKEN_PATH = path.join(os.homedir(), '.logfit-sync-token');
const VERBOSE = process.argv.includes('--verbose');

function kstToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
}

async function request(name, url, options, validate) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, Object.assign({ signal: controller.signal }, options));
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch (error) { /* text 응답 허용 */ }
    const problem = validate(response, json, text);
    return problem ? { name, ok: false, detail: problem } : { name, ok: true, detail: '' };
  } catch (error) {
    return { name, ok: false, detail: String((error && error.message) || error) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  let token = null;
  try { token = fs.readFileSync(TOKEN_PATH, 'utf8').trim(); } catch (error) { /* 아래에서 보고 */ }
  const authHeaders = { 'x-logfit-token': token || '', 'content-type': 'application/json' };
  const today = kstToday();
  const results = [];
  const notes = [];

  results.push(await request('버전 파일', BASE + '/version.txt', {}, (res, _json, text) => {
    if (!res.ok) return 'HTTP ' + res.status;
    if (!/^[0-9a-f]{7,}/.test(text.trim())) return '내용 이상: ' + text.slice(0, 40);
    notes.push('배포 버전 ' + text.trim());
    return null;
  }));

  results.push(await request('API 헬스', BASE + '/api/health', {}, (res, json) => {
    if (!res.ok) return 'HTTP ' + res.status;
    if (!json || json.ok !== true) return '응답 이상';
    return null;
  }));

  if (!token) {
    results.push({ name: '동기화 토큰', ok: false, detail: TOKEN_PATH + ' 없음' });
  } else {
    results.push(await request('기록 동기화', BASE + '/api/records', { headers: authHeaders }, (res, json) => {
      if (!res.ok) return 'HTTP ' + res.status;
      if (!json || !Array.isArray(json.records)) return '응답 형식 이상';
      notes.push('서버 기록 ' + json.records.length + '건 · 일정 ' + (json.schedules || []).length + '건');
      return null;
    }));

    results.push(await request('주간 리포트', BASE + '/api/report/latest', { method: 'POST', headers: authHeaders, body: '{}' }, (res, json) => {
      if (!res.ok) return 'HTTP ' + res.status;
      if (!json || !('report' in json)) return '응답 형식 이상';
      return null;
    }));

    // 오늘 제안: 05:30 아침 크론이 돌았다면 캐시가 있어야 한다.
    // 캐시가 없으면 여기서 새로 생성되며(자가 복구), 크론 미작동 경고를 출력한다.
    results.push(await request('오늘 제안', BASE + '/api/agent/suggest', { method: 'POST', headers: authHeaders, body: JSON.stringify({ today }) }, (res, json) => {
      if (!res.ok) return 'HTTP ' + res.status + (json && json.error ? ' ' + json.error : '');
      if (!json || !json.suggestion || !json.suggestion.headline) return '제안 없음';
      if (!json.cached) notes.push('⚠️ 오늘 제안 캐시가 없어 새로 생성함 — 아침 5:30 크론이 안 돌았을 수 있어요');
      return null;
    }));
  }

  const failed = results.filter((r) => !r.ok);
  const warning = notes.filter((n) => n.startsWith('⚠️'));
  if (failed.length || warning.length || VERBOSE) {
    const lines = [];
    lines.push((failed.length ? '🚨 LogFit 스모크 체크 실패 ' + failed.length + '건' : '✅ LogFit 스모크 체크 통과') + ' · ' + today);
    results.forEach((r) => { if (!r.ok || VERBOSE) lines.push((r.ok ? '· OK ' : '· 실패 ') + r.name + (r.detail ? ' — ' + r.detail : '')); });
    notes.forEach((n) => { if (n.startsWith('⚠️') || VERBOSE) lines.push(n); });
    process.stdout.write(lines.join('\n') + '\n');
  }
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  process.stdout.write('🚨 LogFit 스모크 체크 자체 오류: ' + String((error && error.message) || error) + '\n');
  process.exit(1);
});
