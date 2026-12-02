import { handleAgentParse, handleAgentCoach, handleAgentSuggest } from './agent.js';
import { generateWeeklyReport, loadLatestReport, kstToday } from './report.js';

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

// 같은 id는 클라이언트가 보낸 쪽으로 덮어쓰는 union 병합.
// 삭제는 전파되지 않는다(MVP 단계에서는 기록 삭제가 서버에 반영되지 않음).
function mergeById(existing, incoming, idField) {
  const map = new Map();
  for (const item of Array.isArray(existing) ? existing : []) {
    if (item && item[idField]) map.set(item[idField], item);
  }
  for (const item of Array.isArray(incoming) ? incoming : []) {
    if (item && item[idField]) map.set(item[idField], item);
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
    if (url.pathname !== '/api/records' && !isAgentRoute && !isReportRoute) {
      return jsonResponse({ error: 'not_found' }, 404);
    }

    const token = request.headers.get('x-logfit-token');
    if (!env.SYNC_TOKEN || !token || token !== env.SYNC_TOKEN) {
      return jsonResponse({ error: 'unauthorized' }, 401);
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

  // 매주 일요일 20:30 KST (11:30 UTC) 주간 리포트 생성 + (설정 시) 텔레그램 발송
  async scheduled(event, env, ctx) {
    if (!env.ANTHROPIC_API_KEY) return;
    ctx.waitUntil(generateWeeklyReport(env, kstToday()).catch(() => {}));
  },
};
