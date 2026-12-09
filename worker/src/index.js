import { handleAgentParse, handleAgentCoach, handleAgentSuggest, runMorningSuggestion, pushTodaySuggestion } from './agent.js';
import { generateWeeklyReport, loadLatestReport, kstToday } from './report.js';
import { addSubscription, removeSubscription, sendPushToAll } from './push.js';

const STATE_KEY = 'state.v1';
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

function corsHeaders() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'content-type,x-logfit-token',
    'access-control-max-age': '86400',
  };
}

function jsonResponse(body, status, extra) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({}, JSON_HEADERS, corsHeaders(), extra || {}),
  });
}

// 같은 id는 "더 최근에 수정된 쪽"이 이기는 union 병합.
// 수정 시각(updated_at, 없으면 deleted_at)이 없는 옛 복사본은 가장 오래된 것으로 취급해,
// 한 기기에서 지운 기록을 다른 기기의 묵은 복사본이 되살리지 못하게 한다.
// 둘 다 시각이 없으면 기존처럼 보낸 쪽이 이긴다.
function mergeById(existing, incoming, idField) {
  const modifiedAt = (item) => Date.parse((item && (item.updated_at || item.deleted_at)) || '') || 0;
  const map = new Map();
  for (const item of Array.isArray(existing) ? existing : []) {
    if (item && item[idField]) map.set(item[idField], item);
  }
  for (const item of Array.isArray(incoming) ? incoming : []) {
    if (!item || !item[idField]) continue;
    const current = map.get(item[idField]);
    if (!current || modifiedAt(item) >= modifiedAt(current)) map.set(item[idField], item);
  }
  return Array.from(map.values());
}

async function loadState(env) {
  try {
    const raw = await env.LOGFIT_KV.get(STATE_KEY);
    const state = raw ? JSON.parse(raw) : null;
    if (state && typeof state === 'object') {
      return {
        records: Array.isArray(state.records) ? state.records : [],
        schedules: Array.isArray(state.schedules) ? state.schedules : [],
        updated_at: state.updated_at || null,
      };
    }
  } catch (error) {
    // 손상된 state는 빈 상태로 대체
  }
  return { records: [], schedules: [], updated_at: null };
}

// 저녁 확인: 오늘 계획이 아직 '예정'이면 완료 여부를 묻는 푸시를 보낸다 (LLM 미사용).
async function eveningCheck(env) {
  const state = await loadState(env);
  const today = kstToday();
  const pending = state.schedules.filter((s) => {
    if (!s || s.status !== 'scheduled') return false;
    const date = s.planned_start_at ? String(s.planned_start_at).slice(0, 10) : s.plan_date;
    return date === today;
  });
  if (!pending.length) return;
  // 오늘 완료한 운동 기록이 이미 있으면 "했나요?" 푸시가 모순이므로 보내지 않는다
  // (계획과 다른 운동을 했더라도, 이미 기록한 사람에게 확인 알림은 군더더기다).
  const exercisedToday = state.records.some((r) => r && !r.deleted && r.type === 'exercise' && r.completion === 'completed' && r.record_date === today);
  if (exercisedToday) return;
  const names = pending.map((s) => (s.activity_name || '운동') + (s.expected_duration_min ? ' ' + s.expected_duration_min + '분' : '')).join(', ');
  await sendPushToAll(env, {
    title: '🌙 오늘 운동 확인',
    body: names + ' 했나요? 앱에서 ✅ 완료를 누르거나, 못 했으면 「못 했어요」로 알려주세요.',
    tag: 'logfit-evening',
    data: { url: './' },
  });
}

// 크론 작업 실패 시 KV에 기록하고 사용자에게 푸시로 알린다 — 조용히 삼키면 "안 온 알림"을 아무도 모른다.
async function logOpsFailure(env, taskName, error) {
  const message = String((error && error.message) || error || 'unknown').slice(0, 300);
  try {
    let log = [];
    try { log = JSON.parse((await env.LOGFIT_KV.get('ops.failures.v1')) || '[]'); } catch (parseError) { log = []; }
    if (!Array.isArray(log)) log = [];
    log.push({ task: taskName, error: message, at: new Date().toISOString() });
    await env.LOGFIT_KV.put('ops.failures.v1', JSON.stringify(log.slice(-50)));
  } catch (kvError) {}
  try {
    await sendPushToAll(env, {
      title: '⚠️ LogFit 작업 실패',
      body: taskName + ' 작업이 실패했어요 (' + message.slice(0, 80) + '). 앱에서 수동으로 다시 실행할 수 있어요.',
      tag: 'logfit-ops',
      data: { url: './' },
    });
  } catch (pushError) {}
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (url.pathname === '/api/health') {
      return jsonResponse({ ok: true, now: new Date().toISOString() });
    }

    const isAgentRoute = url.pathname === '/api/agent/parse' || url.pathname === '/api/agent/coach' || url.pathname === '/api/agent/suggest';
    const isReportRoute = url.pathname === '/api/report/latest' || url.pathname === '/api/report/run';
    const isPushRoute = url.pathname === '/api/push/subscribe' || url.pathname === '/api/push/unsubscribe' || url.pathname === '/api/push/test';
    const isRespondRoute = url.pathname === '/api/suggest/respond';
    const isSuggestPushRoute = url.pathname === '/api/suggest/push';
    const isOpsRoute = url.pathname === '/api/ops/failures';
    const isConfigRoute = url.pathname === '/api/config';
    const isBodyRoute = url.pathname === '/api/body';
    if (url.pathname !== '/api/records' && !isAgentRoute && !isReportRoute && !isPushRoute && !isRespondRoute && !isSuggestPushRoute && !isOpsRoute && !isConfigRoute && !isBodyRoute) {
      return jsonResponse({ error: 'not_found' }, 404);
    }

    const token = request.headers.get('x-logfit-token');
    if (!env.SYNC_TOKEN || !token || token !== env.SYNC_TOKEN) {
      return jsonResponse({ error: 'unauthorized' }, 401);
    }

    // 서버 설정: 날씨 위치 — 좌표만 바꾸면 다른 지역 사용자 사례로 동작한다 (확장성).
    if (isConfigRoute) {
      let cfg = {};
      try { cfg = JSON.parse((await env.LOGFIT_KV.get('config.v1')) || '{}'); } catch (error) { cfg = {}; }
      if (request.method === 'POST') {
        let body = {};
        try { body = await request.json(); } catch (error) { return jsonResponse({ error: 'invalid_json' }, 400); }
        if (body.location !== undefined) {
          const loc = body.location;
          const lat = Number(loc && loc.lat);
          const lon = Number(loc && loc.lon);
          if (loc === null) {
            delete cfg.location; // 기본 위치(서울 여의도)로 복귀
          } else if (Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lon) && lon >= -180 && lon <= 180) {
            cfg.location = { name: String((loc && loc.name) || '사용자 지정').slice(0, 40), lat, lon };
          } else {
            return jsonResponse({ error: 'invalid_location' }, 400);
          }
          await env.LOGFIT_KV.put('config.v1', JSON.stringify(cfg));
          // 위치가 바뀌면 오늘 제안 캐시를 지워 다음 요청이 새 위치 날씨로 생성되게 한다.
          try { await env.LOGFIT_KV.delete('suggest.v2.' + kstToday()); } catch (error) {}
        }
      }
      return jsonResponse({ config: cfg });
    }

    // 신체 지표 수신: 아이폰 단축어가 Apple 건강(인바디 연동)의 체중·체지방·근육량을 보내는 창구.
    // 하루 1건으로 고정된 id를 써서, 같은 날 여러 번 재면 마지막 값으로 덮어쓴다.
    if (isBodyRoute) {
      if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
      let body = {};
      try { body = await request.json(); } catch (error) { return jsonResponse({ error: 'invalid_json' }, 400); }
      const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
      const weight = Number(body.weight_kg);
      const fat = Number(body.body_fat_pct);
      const muscle = Number(body.muscle_kg);
      const hasWeight = inRange(weight, 20, 300);
      const hasFat = inRange(fat, 1, 60);
      const hasMuscle = inRange(muscle, 5, 100);
      if (!hasWeight && !hasFat && !hasMuscle) {
        return jsonResponse({ error: 'invalid_body_stats', message: 'weight_kg(20~300), body_fat_pct(1~60), muscle_kg(5~100) 중 하나 이상이 필요해요.' }, 400);
      }
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) ? body.date : kstToday();
      const now = new Date().toISOString();
      const record = {
        id: 'body-shortcut-' + date,
        type: 'body',
        record_date: date,
        completion: 'completed',
        raw_text: '인바디 자동 연동 (Apple 건강)',
        source: 'shortcut',
        created_at: now,
        updated_at: now,
      };
      if (hasWeight) record.weight_kg = Math.round(weight * 10) / 10;
      if (hasFat) record.body_fat_pct = Math.round(fat * 10) / 10;
      if (hasMuscle) record.muscle_kg = Math.round(muscle * 10) / 10;
      const bodyState = await loadState(env);
      bodyState.records = mergeById(bodyState.records, [record], 'id');
      bodyState.updated_at = now;
      await env.LOGFIT_KV.put(STATE_KEY, JSON.stringify(bodyState));
      return jsonResponse({ ok: true, record });
    }

    // 크론 실패 이력 조회 — 운영 증빙(지속가능성)용.
    if (isOpsRoute) {
      let log = [];
      try { log = JSON.parse((await env.LOGFIT_KV.get('ops.failures.v1')) || '[]'); } catch (error) { log = []; }
      return jsonResponse({ failures: Array.isArray(log) ? log : [] });
    }

    // 아침 제안 푸시 수동 재발송 — 크론 실패 시 복구 통로이자 시연용. 캐시된 제안을 그대로 보낸다.
    if (isSuggestPushRoute) {
      if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
      if (!env.ANTHROPIC_API_KEY) return jsonResponse({ error: 'agent_not_configured' }, 503);
      try {
        return jsonResponse(await pushTodaySuggestion(env, kstToday(), sendPushToAll));
      } catch (error) {
        return jsonResponse({ error: 'push_error', message: String(error && error.message || error).slice(0, 300) }, 502);
      }
    }

    // 오늘 제안에 대한 응답(그대로/짧게/쉬기) 기록 — 코치 효과 지표의 원천 데이터.
    if (isRespondRoute) {
      if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
      let body = {};
      try { body = await request.json(); } catch (error) { return jsonResponse({ error: 'invalid_json' }, 400); }
      const choice = ['keep', 'short', 'rest'].includes(body.choice) ? body.choice : null;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) ? body.date : null;
      // 빈 본문이면 응답 이력 조회 — 주간 탭의 코치 효과 카드가 읽는다 (/api/config와 같은 패턴).
      if (!choice && !date) {
        let log = [];
        try { log = JSON.parse((await env.LOGFIT_KV.get('suggest.responses.v1')) || '[]'); } catch (error) { log = []; }
        return jsonResponse({ responses: Array.isArray(log) ? log : [] });
      }
      if (!choice || !date) return jsonResponse({ error: 'invalid_response' }, 400);
      let log = [];
      try { log = JSON.parse((await env.LOGFIT_KV.get('suggest.responses.v1')) || '[]'); } catch (error) { log = []; }
      if (!Array.isArray(log)) log = [];
      log = log.filter((item) => item && item.date !== date); // 같은 날 응답은 마지막 것만
      log.push({ date, choice, at: new Date().toISOString() });
      await env.LOGFIT_KV.put('suggest.responses.v1', JSON.stringify(log.slice(-90)));
      return jsonResponse({ ok: true });
    }

    if (isPushRoute) {
      if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
      let body = {};
      try { body = await request.json(); } catch (error) { body = {}; }
      try {
        if (url.pathname === '/api/push/subscribe') {
          const result = await addSubscription(env, body.subscription);
          return jsonResponse(result.body, result.status);
        }
        if (url.pathname === '/api/push/unsubscribe') {
          const result = await removeSubscription(env, String(body.endpoint || ''));
          return jsonResponse(result.body, result.status);
        }
        // /api/push/test: 등록된 모든 기기로 즉시 테스트 알림
        const push = await sendPushToAll(env, { title: 'LogFit 알림 테스트', body: '아침 5시 30분에 이 알림으로 운동 제안이 와요 🌅', tag: 'logfit-test', data: { url: './' } });
        return jsonResponse(push);
      } catch (error) {
        return jsonResponse({ error: 'push_error', message: String(error && error.message || error).slice(0, 300) }, 502);
      }
    }

    if (isReportRoute) {
      if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
      if (url.pathname === '/api/report/latest') {
        return jsonResponse({ report: await loadLatestReport(env) });
      }
      if (!env.ANTHROPIC_API_KEY) return jsonResponse({ error: 'agent_not_configured' }, 503);
      try {
        return jsonResponse({ report: await generateWeeklyReport(env, kstToday()) });
      } catch (error) {
        return jsonResponse({ error: 'report_error', message: String(error && error.message || error).slice(0, 300) }, 502);
      }
    }

    if (isAgentRoute) {
      if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
      if (!env.ANTHROPIC_API_KEY) return jsonResponse({ error: 'agent_not_configured', message: 'ANTHROPIC_API_KEY secret이 등록되지 않았습니다.' }, 503);
      let body = {};
      try {
        body = await request.json();
      } catch (error) {
        return jsonResponse({ error: 'invalid_json' }, 400);
      }
      try {
        const result = url.pathname === '/api/agent/parse'
          ? await handleAgentParse(body, env)
          : url.pathname === '/api/agent/suggest'
            ? await handleAgentSuggest(body, env)
            : await handleAgentCoach(body, env);
        return jsonResponse(result.body, result.status);
      } catch (error) {
        return jsonResponse({ error: 'agent_error', message: String(error && error.message || error).slice(0, 300) }, 502);
      }
    }

    const state = await loadState(env);

    if (request.method === 'POST') {
      let body = {};
      try {
        body = await request.json();
      } catch (error) {
        return jsonResponse({ error: 'invalid_json' }, 400);
      }
      state.records = mergeById(state.records, body.records, 'id');
      state.schedules = mergeById(state.schedules, body.schedules, 'schedule_id');
      if (typeof body.profile === 'string' && body.profile.trim()) state.profile = body.profile.slice(0, 500);
      state.updated_at = new Date().toISOString();
      await env.LOGFIT_KV.put(STATE_KEY, JSON.stringify(state));
      return jsonResponse(state);
    }

    if (request.method === 'GET') {
      return jsonResponse(state);
    }

    return jsonResponse({ error: 'method_not_allowed' }, 405);
  },

  // 크론: 일요일 20:30 KST 주간 리포트 / 매일 05:30 KST 아침 제안 푸시 / 매일 21:30 KST 저녁 확인 푸시
  async scheduled(event, env, ctx) {
    if (event.cron === '30 12 * * *') {
      ctx.waitUntil(eveningCheck(env).catch((error) => logOpsFailure(env, '저녁 운동 확인', error)));
      return;
    }
    if (!env.ANTHROPIC_API_KEY) return;
    if (event.cron === '30 20 * * *') {
      ctx.waitUntil(runMorningSuggestion(env, kstToday(), sendPushToAll).catch((error) => logOpsFailure(env, '아침 운동 제안', error)));
      return;
    }
    ctx.waitUntil(generateWeeklyReport(env, kstToday()).catch((error) => logOpsFailure(env, '주간 리포트 생성', error)));
  },
};
