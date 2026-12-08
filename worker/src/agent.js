// LogFit AI 에이전트 엔드포인트: 자연어 기록 파싱 + 대화형 코치.
// Claude API(Anthropic SDK)를 사용하며, API 키는 wrangler secret ANTHROPIC_API_KEY로 공급된다.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import LogFitAvatar from '../../scripts/logfit-avatar.js';

const MODEL = 'claude-opus-5-5';

// 생활 패턴 기반 운동 가능 시간 (앱 index.html의 LogFitAvailability와 동일 규칙)
const VACATION_SATURDAYS = ['2026-12-19'];
function availabilityRule(today) {
  const day = new Date(today + 'T12:00:00Z').getUTCDay();
  const dayName = ['일', '월', '화', '수', '목', '금', '토'][day];
  let rule;
  if (day === 0) rule = '일요일이라 하루 종일 자유롭게 운동 가능.';
  else if (day === 6) rule = VACATION_SATURDAYS.includes(today)
    ? '방학 토요일이라 수업이 없어 하루 종일 운동 가능.'
    : '토요일 대학원 수업(09~18시)이 있어 아침 06:00~07:00 또는 저녁 19:00 이후만 가능.';
  else rule = '평일 근무(08:30~17:30)와 출퇴근을 고려해 아침 06:00~07:00 또는 저녁 19:00 이후만 가능.';
  return '- 오늘은 ' + dayName + '요일. 운동 가능 시간: ' + rule + ' 제안 시간은 반드시 이 가능 시간 안에서 고른다.';
}

const RecordSchema = z.object({
  type: z.enum(['exercise', 'meal', 'rest']),
  record_date: z.string().describe('YYYY-MM-DD. 사용자가 날짜를 말하지 않았으면 오늘 날짜'),
  date_certainty: z.enum(['certain', 'uncertain']).describe('날짜를 확실히 알 수 있으면 certain'),
  completion: z.enum(['completed', 'planned']).describe('이미 한 일은 completed, 할 예정이면 planned'),
  exercise_type: z.string().nullable().describe('운동이면 운동 이름(예: 요가, 상체 근력운동, 러닝)'),
  item: z.string().nullable().describe('식사면 음식 이름, 휴식이면 내용'),
  meal_period: z.enum(['아침', '점심', '저녁', '간식']).nullable(),
  duration_min: z.number().nullable().describe('운동 시간(분). 모르면 null'),
  raw_text: z.string().describe('이 기록의 근거가 된 사용자 문장 일부'),
});

const ParseResultSchema = z.object({
  records: z.array(RecordSchema),
  note: z.string().nullable().describe('사용자에게 보여줄 짧은 한 줄 설명(한국어). 없으면 null'),
});

function makeClient(env) {
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
}

// ───────────────────────── 자연어 기록 파싱 ─────────────────────────
export async function handleAgentParse(body, env) {
  const text = String(body.text || '').trim();
  if (!text) return { status: 400, body: { error: 'empty_text' } };
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(body.today || '')) ? body.today : new Date().toISOString().slice(0, 10);
  const profile = String(body.profile || '').slice(0, 500);

  const client = makeClient(env);
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 4096,
    output_config: { format: zodOutputFormat(ParseResultSchema, 'logfit_records') },
    system: [
      'LogFit 피트니스 앱의 기록 파서. 사용자의 한국어 문장에서 운동/식사/휴식 기록을 추출한다.',
      '- 오늘 날짜(KST): ' + today,
      '- "어제"는 오늘-1일, "그제"는 오늘-2일. 요일이 언급되면 가장 가까운 과거의 그 요일.',
      '- 여러 활동이 한 문장에 있으면 각각 별도 기록으로 나눈다.',
      '- 근력운동(웨이트, 스쿼트, 푸시업, 플랭크 등)은 exercise_type에 "근력"이라는 말을 포함시킨다(예: "상체 근력운동", "스쿼트 근력운동"). 요가·러닝·수영 등은 그대로 쓴다.',
      '- 횟수만 말한 경우(스쿼트 100개) duration_min은 null.',
      '- 기록이 아닌 질문/요청이면 records를 빈 배열로 하고 note에 이유를 쓴다.',
      profile ? '- 사용자 평소 루틴: ' + profile : '',
    ].filter(Boolean).join('\n'),
    messages: [{ role: 'user', content: text }],
  });

  const parsed = response.parsed_output;
  if (!parsed) return { status: 502, body: { error: 'parse_failed' } };
  return { status: 200, body: parsed };
}

// ───────────────────────── 대화형 코치 (tool use) ─────────────────────────
// 위치는 KV 설정(config.v1)에서 읽는다 — 좌표만 바꾸면 다른 지역 사용자로 동작한다 (확장성).
const DEFAULT_LOCATION = { name: '서울 여의도', lat: 37.5283, lon: 126.9349 };
export async function loadLocation(env) {
  try {
    const raw = await env.LOGFIT_KV.get('config.v1');
    const cfg = raw ? JSON.parse(raw) : null;
    const loc = cfg && cfg.location;
    if (loc && Number.isFinite(Number(loc.lat)) && Number.isFinite(Number(loc.lon))) {
      return { name: String(loc.name || '사용자 지정').slice(0, 40), lat: Number(loc.lat), lon: Number(loc.lon) };
    }
  } catch (error) {}
  return DEFAULT_LOCATION;
}
async function fetchWeather(date, loc) {
  const where = loc || DEFAULT_LOCATION;
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + where.lat + '&longitude=' + where.lon
    + '&daily=temperature_2m_min,temperature_2m_max,precipitation_probability_max,windspeed_10m_max'
    + '&hourly=temperature_2m,precipitation_probability,windspeed_10m'
    + '&timezone=Asia%2FSeoul&start_date=' + date + '&end_date=' + date;
  const response = await fetch(url);
  if (!response.ok) throw new Error('weather_http_' + response.status);
  const data = await response.json();
  const daily = data.daily || {};
  // 시간대별 요약: 하루 최대 강수확률만 보면 밤비 예보에도 "종일 비"가 되므로,
  // 운동 가능한 세 시간대(아침/낮/저녁)로 나눠 따로 전달한다.
  const hourly = data.hourly || {};
  const slotOf = (name, from, to) => {
    const idx = [];
    (hourly.time || []).forEach((t, i) => { const h = Number(String(t).slice(11, 13)); if (h >= from && h <= to) idx.push(i); });
    if (!idx.length) return null;
    const nums = (arr) => idx.map((i) => Number((arr || [])[i])).filter((v) => Number.isFinite(v));
    const avg = (vs) => (vs.length ? Math.round(vs.reduce((a, b) => a + b, 0) / vs.length) : null);
    const max = (vs) => (vs.length ? Math.max(...vs) : null);
    return { slot: name, temp_c: avg(nums(hourly.temperature_2m)), precip_pct: max(nums(hourly.precipitation_probability)), wind_kmh: max(nums(hourly.windspeed_10m)) };
  };
  return {
    date,
    location_name: where.name,
    temp_min_c: daily.temperature_2m_min && daily.temperature_2m_min[0],
    temp_max_c: daily.temperature_2m_max && daily.temperature_2m_max[0],
    precipitation_probability_pct: daily.precipitation_probability_max && daily.precipitation_probability_max[0],
    windspeed_max_kmh: daily.windspeed_10m_max && daily.windspeed_10m_max[0],
    hours: [slotOf('아침(06~09시)', 6, 9), slotOf('낮(11~15시)', 11, 15), slotOf('저녁(18~22시)', 18, 22)].filter(Boolean),
  };
}

// ───────────────────────── 오늘 운동 제안 (날씨 + 최근 기록 기반, 하루 캐시) ─────────────────────────
const SuggestSchema = z.object({
  headline: z.string().describe('한 줄 운동 제안. 이모지 1개로 시작하고 시간대·운동·시간(분)을 포함. 예: "🧘 저녁 요가 40분 어때요?"'),
  detail: z.string().describe('제안 근거 2~3문장(한국어, 마크다운 금지). 날씨와 최근 기록을 자연스럽게 언급'),
  indoor: z.boolean().describe('실내 운동 제안이면 true'),
  activity: z.string().describe('제안 운동 이름(예: 요가, 상체 근력운동, 러닝). 근력 운동이면 이름에 "근력"을 포함'),
  duration_min: z.number().describe('제안 운동 시간(분)'),
  time_label: z.enum(['아침', '점심', '저녁']).describe('추천 시간대'),
  reason_line: z.string().describe('오늘 제안이 이렇게 나온 가장 큰 이유 한 줄(어제 응답, 최근 패턴, 날씨, 오늘 제약 중 하나). 예: "어제 짧게를 선택하셔서 오늘은 부담을 낮췄어요". 특별한 맥락이 없으면 날씨나 주간 목표를 근거로 쓴다'),
});

export async function handleAgentSuggest(body, env) {
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(body.today || '')) ? body.today : new Date().toISOString().slice(0, 10);
  const cacheKey = 'suggest.v2.' + today;
  // 당일 제약(예: "오늘은 20분만 가능") — 있으면 캐시를 건너뛰고 새로 생성한다.
  const constraintMin = Number(body.constraint_min);
  const hasConstraint = Number.isFinite(constraintMin) && constraintMin >= 10 && constraintMin <= 180;
  // 시간대 변경 요청(예: "아침 말고 저녁에 할래") — 있으면 캐시를 건너뛰고 그 시간대로 다시 제안한다.
  const timePref = ['아침', '점심', '저녁'].includes(body.time_pref) ? body.time_pref : null;
  if (!body.force && !hasConstraint && !timePref) {
    try {
      const cached = await env.LOGFIT_KV.get(cacheKey);
      if (cached) return { status: 200, body: { suggestion: JSON.parse(cached), cached: true } };
    } catch (error) {}
  }

  let weather = null;
  try { weather = await fetchWeather(today, await loadLocation(env)); } catch (error) {}

  const raw = await env.LOGFIT_KV.get('state.v1');
  const state = raw ? JSON.parse(raw) : {};
  const records = (Array.isArray(state.records) ? state.records : []).filter((r) => r && !r.deleted);
  const schedules = Array.isArray(state.schedules) ? state.schedules : [];
  const profile = String(body.profile || state.profile || '').slice(0, 500);

  const cutoff = new Date(today + 'T00:00:00Z');
  cutoff.setUTCDate(cutoff.getUTCDate() - 7);
  const cutoffDate = cutoff.toISOString().slice(0, 10);
  const recent = records
    .filter((r) => r && r.record_date && r.record_date >= cutoffDate && r.record_date <= today)
    .map((r) => r.record_date + ' ' + (r.type === 'meal' ? '식사 ' + (r.item || '') : (r.exercise_type || r.item || r.type)) + (r.duration_min ? ' ' + r.duration_min + '분' : ''));
  // 아직 '예정'인 계획만 응원 대상 — 이미 완료했거나 '못 했어요'로 넘긴 계획을 하라고 권하지 않는다.
  const todayPlans = schedules
    .filter((s) => s && (s.status || 'scheduled') === 'scheduled' && (String(s.planned_start_at || '').slice(0, 10) === today || s.plan_date === today))
    .map((s) => (s.time_label || String(s.planned_start_at || '').slice(11, 16) || '시간 미정') + ' ' + (s.activity_name || '운동'));
  const avatar = LogFitAvatar.computeAvatarState(records, today);
  const weekStart = LogFitAvatar.weekStartOf(today);
  const weekRunCount = records.filter((r) => r && r.type === 'exercise' && r.record_date && r.record_date >= weekStart && r.record_date <= today && /러닝|달리|조깅/.test(String(r.exercise_type || '') + ' ' + String(r.item || '') + ' ' + String(r.raw_text || ''))).length;
  const isMorning = body.context === 'morning';

  // 제안 응답 이력: 어제 응답(그대로/짧게/쉬기)을 오늘 제안의 "이유 한 줄"에 연결한다.
  let responseLog = [];
  try { responseLog = JSON.parse((await env.LOGFIT_KV.get('suggest.responses.v1')) || '[]'); } catch (error) { responseLog = []; }
  if (!Array.isArray(responseLog)) responseLog = [];
  const yesterdayDate = (() => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })();
  const choiceLabel = { keep: '그대로 할게요', short: '짧게 할게요', rest: '오늘은 쉴래요' };
  // 버튼 응답과 실제 기록이 어긋나면 기록이 이긴다(예: '쉬래요'를 누르고도 실제로는 운동한 날).
  const exerciseMinutesOn = (date) => records
    .filter((r) => r && r.type === 'exercise' && r.completion === 'completed' && r.record_date === date)
    .reduce((sum, r) => sum + (Number(r.duration_min) > 0 ? Number(r.duration_min) : 0), 0);
  const reconcileResponse = (entry) => {
    if (!entry) return null;
    const label = choiceLabel[entry.choice] || entry.choice;
    const minutes = exerciseMinutesOn(entry.date);
    if (entry.choice === 'rest' && minutes > 0) return '쉬겠다고 답했지만 실제로는 운동함(총 ' + minutes + '분)';
    if ((entry.choice === 'keep' || entry.choice === 'short') && minutes === 0) return '"' + label + '"라고 답했지만 완료된 운동 기록은 없음';
    return label;
  };
  const yesterdayResponse = responseLog.find((r) => r && r.date === yesterdayDate);
  const recentResponses = responseLog.filter((r) => r && r.date >= cutoffDate && r.date < today).map((r) => r.date + ' ' + reconcileResponse(r));

  // 3단계: 반복 패턴 감지 — 최근 14일에 '짧게'를 3회 이상 골랐고 프로필에 아직 없으면,
  // 짧은 버전을 기본으로 저장할지 앱에서 한 번 묻는다 (결정은 사용자 확인 후 프로필에 저장).
  const twoWeeksAgo = (() => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 14); return d.toISOString().slice(0, 10); })();
  const shortCount = responseLog.filter((r) => r && r.choice === 'short' && r.date >= twoWeeksAgo && r.date <= today).length;
  const patternHint = shortCount >= 3 && !/짧은 (버전|운동)[^/]*선호/.test(profile)
    ? {
        type: 'short_preference',
        count: shortCount,
        question: '최근 2주 동안 "짧게"를 ' + shortCount + '번 고르셨어요. 앞으로 짧은 버전(30분 이내)을 기본으로 제안해 드릴까요?',
        profile_line: '짧은 버전(30분 이내) 운동을 선호',
      }
    : null;

  const client = makeClient(env);
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 2048,
    output_config: { format: zodOutputFormat(SuggestSchema, 'logfit_suggestion') },
    system: [
      'LogFit 앱의 AI 운동 코치. 오늘 하루의 운동 제안 한 건을 만든다. 따뜻하고 간결한 한국어.',
      '- 오늘 날짜(KST): ' + today,
      availabilityRule(today),
      '- 주간 목표는 운동한 날 3일. 무리한 강도는 권하지 않는다.',
      isMorning ? '- 지금은 아침 5시 30분, 기상 알람과 함께 보내는 제안이다. 오늘 하루의 운동을 상쾌하게 시작할 수 있게 쓴다.' : '',
      '- 제안 날씨 규칙(우선순위 순):',
      '  1) 강수확률은 반드시 시간대별(weather.hours)로 판단한다. 제안하는 시간대의 강수확률이 60% 이상이면 그 시간대는 실내를 제안하고, 강수확률이 낮은 시간대가 있으면 그 시간대의 야외 운동을 제안해도 좋다. 하루 최대 강수확률(precipitation_probability_pct)만 보고 "종일 비"라고 말하지 않는다.',
      '  2) 그 시간대 바람이 강하지 않고(25km/h 미만) 기온이 영하 2℃ 이상이면 야외 아침 달리기 30분을 제안하기 좋은 날씨다.',
      '  3) 아침 달리기는 주 2회를 목표로 한다. 이번 주 러닝 횟수가 2회 미만이고 날씨가 2)를 만족하면 아침 달리기 30분을 우선 제안한다. 이미 2회를 채웠으면 요가나 근력운동을 제안한다.',
      '- 오늘 이미 계획이 있으면 그 계획을 응원하는 제안으로 만든다.',
      hasConstraint ? '- 오늘 사용자 제약: 운동 가능 시간이 ' + constraintMin + '분뿐이다. duration_min은 반드시 ' + constraintMin + '분 이하로, 그 시간 안에 효과적인 운동을 제안한다. reason_line에 이 제약을 반영한다.' : '',
      timePref ? '- 사용자가 오늘은 ' + timePref + ' 시간대에 운동하고 싶다고 했다. time_label을 반드시 "' + timePref + '"로 하고, 그 시간대의 날씨(weather.hours)로 실내/야외를 판단한다. reason_line에 이 요청을 반영한다.' : '',
      '- 아침 시간대가 비(강수확률 60% 이상)이거나 기온 0℃ 이하로 추우면, 본 제안은 저녁 운동으로 하고 detail에 아침엔 5~10분 가벼운 실내 스트레칭을 곁들여 권한다.',
      '- yesterday_response는 버튼 응답을 실제 기록과 대조해 보정한 사실이다. reason_line에 자연스럽게 연결하되(예: 어제 쉬었으면 가볍게 다시 시작), 응답과 기록이 어긋났던 날(예: 쉬겠다고 했지만 실제로는 운동함)은 기록 쪽을 사실로 말한다. 실제로 운동한 날을 쉬었다고 말하지 않는다.',
      '- 사용자 루틴에 "짧은 버전 선호"가 있으면 duration_min을 30분 이하로 제안한다.',
      profile ? '- 사용자 평소 루틴: ' + profile : '',
    ].filter(Boolean).join('\n'),
    messages: [{
      role: 'user',
      content: JSON.stringify({
        weather: weather || '날씨 조회 실패',
        recent_7d_records: recent.slice(-30),
        today_plans: todayPlans,
        this_week_run_count: weekRunCount,
        week_progress: { level: avatar.level, stage: avatar.stageName, this_week: avatar.thisWeek, streak_weeks: avatar.streakWeeks },
        yesterday_response: reconcileResponse(yesterdayResponse),
        recent_responses: recentResponses.slice(-7),
        today_constraint_min: hasConstraint ? constraintMin : null,
        time_preference: timePref,
      }) + '\n위 데이터를 바탕으로 오늘 운동 제안을 만들어줘.',
    }],
  });

  const parsed = response.parsed_output;
  if (!parsed) return { status: 502, body: { error: 'suggest_failed' } };
  const suggestion = Object.assign({}, parsed, { date: today, weather, generated_at: new Date().toISOString(), constraint_min: hasConstraint ? constraintMin : null, pattern_hint: patternHint });
  try { await env.LOGFIT_KV.put(cacheKey, JSON.stringify(suggestion), { expirationTtl: 172800 }); } catch (error) {}
  return { status: 200, body: { suggestion } };
}

// 매일 아침 5:30 KST 크론: 제안을 새로 만들어 캐시하고, 푸시 구독자에게 알림을 보낸다.
export async function runMorningSuggestion(env, today, sendPushToAll) {
  const result = await handleAgentSuggest({ today, force: true, context: 'morning' }, env);
  if (result.status !== 200 || !result.body.suggestion) return { error: 'suggest_failed' };
  return sendSuggestionPush(env, result.body.suggestion, sendPushToAll);
}

// 수동 재발송: 캐시된 오늘 제안을 그대로 푸시로 보낸다 (크론 실패 복구·시연용, 재생성 없음).
export async function pushTodaySuggestion(env, today, sendPushToAll) {
  let s = null;
  try { s = JSON.parse((await env.LOGFIT_KV.get('suggest.v2.' + today)) || 'null'); } catch (error) { s = null; }
  if (!s || !s.headline) {
    const result = await handleAgentSuggest({ today }, env);
    if (result.status !== 200 || !result.body.suggestion) return { error: 'suggest_failed' };
    s = result.body.suggestion;
  }
  return sendSuggestionPush(env, s, sendPushToAll);
}

async function sendSuggestionPush(env, s, sendPushToAll) {
  const w = s.weather;
  const weatherLine = w && w.temp_max_c != null
    ? ' (' + (w.location_name || '서울') + ' ' + Math.round(w.temp_min_c) + '~' + Math.round(w.temp_max_c) + '℃' + (w.precipitation_probability_pct != null ? ', 강수 ' + w.precipitation_probability_pct + '%' : '') + ')'
    : '';
  // 알림 탭은 항상 홈(제안 카드)으로 연다 — 내용을 읽고 수락해야 수련 시작 여부를 묻는다.
  // (#yoga 직행은 제안을 보기도 전에 수련 화면이 덮어버려 사용성이 나빴다)
  const isYoga = /요가|스트레칭/.test(String(s.activity || '') + ' ' + String(s.headline || ''));
  const push = await sendPushToAll(env, {
    title: '🌅 오늘 운동 제안' + weatherLine,
    body: s.headline + '\n' + s.detail + (isYoga ? '\n🧘 앱에서 수락하면 아바타와 바로 수련할 수 있어요' : ''),
    tag: 'logfit-morning',
    data: { url: './' },
  });
  return { suggestion: s, push };
}

export async function handleAgentCoach(body, env) {
  const history = Array.isArray(body.messages) ? body.messages : [];
  const clean = history
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (!clean.length || clean[clean.length - 1].role !== 'user') {
    return { status: 400, body: { error: 'need_user_message' } };
  }
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(body.today || '')) ? body.today : new Date().toISOString().slice(0, 10);
  const profile = String(body.profile || '').slice(0, 500);

  const getFitnessState = betaZodTool({
    name: 'get_fitness_state',
    description: '사용자의 운동 기록 현황을 조회한다: 아바타 레벨, 주간 달성, 스트릭, 근력 세션 수, 최근 2주 기록 목록.',
    inputSchema: z.object({}),
    run: async () => {
      const raw = await env.LOGFIT_KV.get('state.v1');
      const state = raw ? JSON.parse(raw) : { records: [] };
      const records = (Array.isArray(state.records) ? state.records : []).filter((r) => r && !r.deleted);
      const avatar = LogFitAvatar.computeAvatarState(records, today);
      const cutoff = new Date(today + 'T00:00:00Z');
      cutoff.setUTCDate(cutoff.getUTCDate() - 14);
      const recent = records
        .filter((r) => r && r.record_date && r.record_date >= cutoff.toISOString().slice(0, 10))
        .map((r) => ({ date: r.record_date, type: r.type, name: r.exercise_type || r.item || '', duration_min: r.duration_min, completion: r.completion }));
      return JSON.stringify({ avatar, recent_records: recent });
    },
  });

  const getWeather = betaZodTool({
    name: 'get_weather',
    description: '사용자가 설정한 위치의 하루 날씨 예보를 조회한다. 오늘부터 7일 이내 날짜만 가능.',
    inputSchema: z.object({ date: z.string().describe('YYYY-MM-DD') }),
    run: async (input) => {
      try {
        return JSON.stringify(await fetchWeather(input.date, await loadLocation(env)));
      } catch (error) {
        return JSON.stringify({ error: '날씨 조회 실패: ' + String(error && error.message) });
      }
    },
  });

  const client = makeClient(env);
  const finalMessage = await client.beta.messages.toolRunner({
    model: MODEL,
    max_tokens: 4096,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    tools: [getFitnessState, getWeather],
    system: [
      'LogFit 앱의 AI 운동 코치. 한국어로, 따뜻하지만 간결하게(3~6문장) 답한다.',
      '- 답변은 마크다운 없이 일반 텍스트로만 쓴다(별표·굵게·목록 기호 금지).',
      '- 오늘 날짜(KST): ' + today,
      availabilityRule(today),
      '- 운동을 제안하거나 컨디션 상담을 할 때는 먼저 get_fitness_state로 기록 현황을 확인하고, 야외 운동이 관련되면 get_weather도 확인한다.',
      '- 주간 목표는 운동한 날 3일. 아바타는 달성 주 수로 성장하고, 근력 운동 누적으로 복근이 생긴다.',
      '- 구체적 제안은 시간대·운동·시간(분)을 명시한다. 무리한 강도는 권하지 않는다.',
      profile ? '- 사용자 평소 루틴: ' + profile : '',
    ].filter(Boolean).join('\n'),
    messages: clean,
  }).runUntilDone();

  if (finalMessage.stop_reason === 'refusal') {
    return { status: 200, body: { reply: '죄송해요, 이 요청에는 답할 수 없어요. 운동이나 컨디션에 대해 물어봐 주세요.' } };
  }
  const reply = finalMessage.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim();
  return { status: 200, body: { reply: reply || '답변을 만들지 못했어요. 다시 시도해 주세요.' } };
}
