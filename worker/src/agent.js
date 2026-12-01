// LogFit AI 에이전트 엔드포인트: 자연어 기록 파싱 + 대화형 코치.
// Claude API(Anthropic SDK)를 사용하며, API 키는 wrangler secret ANTHROPIC_API_KEY로 공급된다.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import LogFitAvatar from '../../scripts/logfit-avatar.js';

const MODEL = 'claude-opus-5-5';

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
async function fetchWeather(date) {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=37.5283&longitude=126.9349'
    + '&daily=temperature_2m_min,temperature_2m_max,precipitation_probability_max,windspeed_10m_max'
    + '&timezone=Asia%2FSeoul&start_date=' + date + '&end_date=' + date;
  const response = await fetch(url);
  if (!response.ok) throw new Error('weather_http_' + response.status);
  const data = await response.json();
  const daily = data.daily || {};
  return {
    date,
    temp_min_c: daily.temperature_2m_min && daily.temperature_2m_min[0],
    temp_max_c: daily.temperature_2m_max && daily.temperature_2m_max[0],
    precipitation_probability_pct: daily.precipitation_probability_max && daily.precipitation_probability_max[0],
    windspeed_max_kmh: daily.windspeed_10m_max && daily.windspeed_10m_max[0],
  };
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
      const records = Array.isArray(state.records) ? state.records : [];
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
    description: '서울(여의도 인근)의 하루 날씨 예보를 조회한다. 오늘부터 7일 이내 날짜만 가능.',
    inputSchema: z.object({ date: z.string().describe('YYYY-MM-DD') }),
    run: async (input) => {
      try {
        return JSON.stringify(await fetchWeather(input.date));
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
