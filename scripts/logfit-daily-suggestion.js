'use strict';

const { ensureDashboardSuggestion } = require('./logfit-bridge');

function optionText(option) {
  if (!option) return '';
  return `${option.label || '옵션'} · ${option.time} ${option.activity} ${option.duration_min}분${option.indoor ? ' · 실내' : ''}`;
}

function formatTelegramSuggestion(suggestion) {
  const options = Array.isArray(suggestion && suggestion.options) ? suggestion.options : [];
  if (!options.length) return '오늘은 조건에 맞는 운동 제안을 만들지 못했어요.';
  if (suggestion.response === 'accepted') {
    return `오늘 운동 계획이 승인되어 있어요.\n${optionText(options[0])}`;
  }
  return [
    '오늘 운동 제안이에요.',
    '',
    ...options.map(optionText),
    '',
    `근거: ${suggestion.reason || '최근 기록과 가능한 시간을 반영했어요.'}`,
    '',
    '어떻게 할까요?',
    '[1안 승인] [대안 선택] [거절]'
  ].join('\n');
}

function buildWebPushPayload(suggestion) {
  const options = Array.isArray(suggestion && suggestion.options) ? suggestion.options : [];
  const first = options[0] || {};
  return {
    title: 'LogFit 오늘의 운동 제안',
    body: first.time && first.activity ? `${first.time} ${first.activity} ${first.duration_min || 30}분 제안이 도착했어요.` : '오늘의 운동 제안을 확인해 주세요.',
    icon: '/assets/icons/icon-192.png',
    badge: '/assets/icons/icon-192.png',
    tag: `logfit-suggestion-${suggestion && suggestion.suggestion_id || 'today'}`,
    data: {
      action: 'open-coach',
      suggestion_id: suggestion && suggestion.suggestion_id || null,
      options: options.map((option) => ({ label: option.label, date: option.date, time: option.time, activity: option.activity, duration_min: option.duration_min, indoor: Boolean(option.indoor) }))
    },
    actions: [{ action: 'open-coach', title: '제안 확인' }]
  };
}

function kstDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

async function createDailySuggestion(now = new Date()) {
  return ensureDashboardSuggestion({ date: kstDate(now), now: now.toISOString(), text: '오늘 운동 추천해줘' });
}

async function main() {
  const result = await createDailySuggestion(new Date());
  process.stdout.write(formatTelegramSuggestion(result.suggestion));
}

if (require.main === module) main().catch((error) => { process.stderr.write(`${error.stack || error}\n`); process.exitCode = 1; });

module.exports = { formatTelegramSuggestion, buildWebPushPayload, createDailySuggestion, kstDate };
