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
  // 시각 없는 계획(plan_date만 있는 경우)도 "계획 대비 실제"에 포함한다.
  const planDateOf = (s) => (s && s.planned_start_at ? String(s.planned_start_at).slice(0, 10) : (s && s.plan_date) || '');
  const weekPlans = schedules
    .filter((s) => { const d = planDateOf(s); return s && d && d >= weekStart && d <= today && s.status !== 'cancelled'; })
    .map((s) => ({ date: planDateOf(s), name: s.activity_name, status: s.status }));

  // 코치 효과 지표: '짧게' 선택한 날과 그중 실제 완료한 날 (알림 클릭 ≠ 도움이 됐다 를 구분)
  let responses = [];
  try { responses = JSON.parse((await env.LOGFIT_KV.get('suggest.responses.v1')) || '[]'); } catch (error) { responses = []; }
  const weekResponses = (Array.isArray(responses) ? responses : []).filter((r) => r && r.date >= weekStart && r.date <= today);
  const shortDays = weekResponses.filter((r) => r.choice === 'short').map((r) => r.date);
  const restDays = weekResponses.filter((r) => r.choice === 'rest').map((r) => r.date);
  const completedDates = new Set(weekRecords.filter((r) => r.type === 'exercise').map((r) => r.date));
  // 수락(그대로/짧게)한 날 중 실제 완료한 날 — "제안 → 수락 → 실행"의 깔때기 수치.
  const acceptedDays = weekResponses.filter((r) => r.choice === 'keep' || r.choice === 'short').map((r) => r.date);
  const acceptedCompleted = acceptedDays.filter((d) => completedDates.has(d)).length;
  const coachMetrics = {
    responded: weekResponses.length,
    accepted: acceptedDays.length,
    accepted_completed: acceptedCompleted,
    follow_rate_pct: acceptedDays.length ? Math.round((acceptedCompleted / acceptedDays.length) * 100) : null,
    short_chosen: shortDays.length,
    short_completed: shortDays.filter((d) => completedDates.has(d)).length,
    keep_chosen: weekResponses.filter((r) => r.choice === 'keep').length,
    rest_chosen: restDays.length,
    // 쉬겠다고 답하고도 실제로는 운동한 날 — 리포트가 그런 날을 "쉰 날"로 쓰지 않게 한다.
    rest_but_exercised: restDays.filter((d) => completedDates.has(d)).length,
  };
  // WHO 신체활동 권고(성인 주당 중강도 150분)와 이번 주 운동 시간을 대조한다 — 도메인 기준을 결과물에 명시.
  const whoMinutes = weekRecords
    .filter((r) => r.type === 'exercise')
    .reduce((sum, r) => sum + (Number(r.duration_min) > 0 ? Number(r.duration_min) : 0), 0);
  const who = { minutes: whoMinutes, target_min: 150, pct: Math.round((whoMinutes / 150) * 100) };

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
        coach_metrics: coachMetrics,
        who_guideline: who,
        who_note: 'who_guideline은 WHO 성인 신체활동 권고(주당 중강도 150분) 대비 이번 주 운동 시간이다. 한 문장으로 짚어줘 — 150분을 넘겼으면 구체적으로 칭찬하고, 못 미치면 다음 주에 몇 분을 어떻게 채울지 제안해.',
        coach_metrics_note: '짧게 선택(short_chosen) 중 실제 완료(short_completed)가 있으면, 시간이 부족한 날 짧게라도 운동하도록 코치가 도운 것이니 한 문장으로 짚어줘. rest_but_exercised는 쉬겠다고 답하고도 실제로 운동한 날 수다 — 그런 날은 쉰 날이 아니라 운동한 날이며, week_records의 실제 기록이 항상 응답보다 사실이다.',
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
    stats: { days: avatar.thisWeek.days, goal: avatar.thisWeek.goal, minutes: avatar.thisWeek.minutes, level: avatar.level, stage: avatar.stageName, streak_weeks: avatar.streakWeeks, coach: coachMetrics, who },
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
