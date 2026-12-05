// 주간 회고 리포트: Cron(일요일 저녁) 또는 수동 트리거로 생성해 KV에 저장하고,
// 텔레그램 봇 secret이 등록돼 있으면 함께 발송한다.
import Anthropic from '@anthropic-ai/sdk';
import LogFitAvatar from '../../scripts/logfit-avatar.js';

const MODEL = 'claude-opus-5-5';
const REPORT_KEY = 'report.latest';

// Cron은 UTC로 돌기 때문에 KST 날짜를 직접 계산한다.
export function kstToday(now) {
  const date = now ? new Date(now) : new Date();
  return new Date(date.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

async function sendTelegram(env, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return false;
  try {
    const response = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text }),
    });
    return response.ok;
  } catch (error) {
    return false;
  }
}

export async function generateWeeklyReport(env, today) {
  const raw = await env.LOGFIT_KV.get('state.v1');
  const state = raw ? JSON.parse(raw) : {};
  const records = (Array.isArray(state.records) ? state.records : []).filter((r) => r && !r.deleted);
  const schedules = Array.isArray(state.schedules) ? state.schedules : [];
  const profile = typeof state.profile === 'string' ? state.profile : '';

  const avatar = LogFitAvatar.computeAvatarState(records, today);
  const weekStart = LogFitAvatar.weekStartOf(today);
  const weekRecords = records
    .filter((r) => r && r.record_date && r.record_date >= weekStart && r.record_date <= today && r.completion === 'completed')
    .map((r) => ({ date: r.record_date, type: r.type, name: r.exercise_type || r.item || '', duration_min: r.duration_min }));
  const weekPlans = schedules
    .filter((s) => s && s.planned_start_at && String(s.planned_start_at).slice(0, 10) >= weekStart && String(s.planned_start_at).slice(0, 10) <= today && s.status !== 'cancelled')
    .map((s) => ({ date: String(s.planned_start_at).slice(0, 10), name: s.activity_name, status: s.status }));

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 2048,
    system: [
      'LogFit 앱의 AI 운동 코치가 보내는 주간 회고 리포트를 작성한다.',
      '- 한국어, 마크다운 없이 일반 텍스트, 5~8문장. 따뜻하고 구체적으로.',
      '- 구성: (1) 이번 주 운동 요약과 칭찬 (2) 계획 대비 실제 (3) 아바타·배지 진행 상황 (4) 다음 주를 위한 제안 1~2가지.',
      '- 기록이 전혀 없으면 질책 대신 부담 없는 재시작 제안을 쓴다.',
      '- 이모지는 2~4개 정도만 가볍게 사용.',
      profile ? '- 사용자 평소 루틴: ' + profile : '',
    ].filter(Boolean).join('\n'),
    messages: [{
      role: 'user',
      content: JSON.stringify({
        week_start: weekStart,
        today,
        week_goal_days: avatar.thisWeek.goal,
        this_week: avatar.thisWeek,
        avatar: { level: avatar.level, stage: avatar.stageName, achieved_weeks: avatar.achievedWeeks, streak_weeks: avatar.streakWeeks, muscle_level: avatar.muscleLevel, next: avatar.next },
        unlocked_benefits: avatar.benefits.filter((b) => b.unlocked).map((b) => b.label),
        week_records: weekRecords,
        week_plans: weekPlans,
      }),
    }],
  });

  if (response.stop_reason === 'refusal') throw new Error('report_refused');
  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  if (!text) throw new Error('report_empty');

  const report = {
    week_start: weekStart,
    generated_at: new Date().toISOString(),
    text,
    stats: { days: avatar.thisWeek.days, goal: avatar.thisWeek.goal, minutes: avatar.thisWeek.minutes, level: avatar.level, stage: avatar.stageName, streak_weeks: avatar.streakWeeks },
  };
  await env.LOGFIT_KV.put(REPORT_KEY, JSON.stringify(report));
  report.telegram_sent = await sendTelegram(env, '📊 LogFit 주간 리포트\n\n' + text);
  return report;
}

export async function loadLatestReport(env) {
  try {
    const raw = await env.LOGFIT_KV.get(REPORT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}
