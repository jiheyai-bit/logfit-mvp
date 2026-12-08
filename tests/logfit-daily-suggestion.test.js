const assert = require('assert');
const { formatTelegramSuggestion, buildWebPushPayload } = require('../scripts/logfit-daily-suggestion');

const suggestion = {
  suggestion_id: 'suggestion-test',
  response: 'none',
  reason: '06:30~07:00 비어 있음 · 최근 7일 횟수 · 근무시간 제외',
  options: [
    { label: '1안', date: '2026-11-29', time: '06:30', activity: '러닝', duration_min: 30, indoor: false },
    { label: '대안', date: '2026-11-29', time: '18:30', activity: '요가', duration_min: 30, indoor: true }
  ]
};

const message = formatTelegramSuggestion(suggestion);
assert.match(message, /오늘 운동 제안/);
assert.match(message, /06:30 러닝 30분/);
assert.match(message, /18:30 요가 30분 · 실내/);
assert.match(message, /1안 승인/);
assert.match(message, /대안 선택/);

const payload = buildWebPushPayload(suggestion);
assert.strictEqual(payload.title, 'LogFit 오늘의 운동 제안');
assert.strictEqual(payload.data.suggestion_id, 'suggestion-test');
assert.strictEqual(payload.data.options[0].time, '06:30');
assert.strictEqual(payload.data.action, 'open-coach');

console.log('Daily suggestion notification contract verified');
