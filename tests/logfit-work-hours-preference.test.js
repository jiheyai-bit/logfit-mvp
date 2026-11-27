const assert = require('assert');
const { buildPlanSuggestion } = require('../scripts/logfit-plan-chain');

const daytime = buildPlanSuggestion({
  date: '2026-11-27',
  now: '2026-11-27T12:00:00+09:00',
  calendar: { connected: true, windows: [{ start: '13:00', end: '13:30' }, { start: '18:30', end: '19:00' }] },
  forecast: null,
  recentRecords: []
});
assert.ok(daytime.options.every((option) => option.time >= '18:00' || (option.time >= '06:30' && option.time < '07:00')), 'work hours must be excluded from suggestion options');
assert.strictEqual(daytime.options[0].time, '18:30');

const morning = buildPlanSuggestion({
  date: '2026-11-28',
  now: '2026-11-28T05:50:00+09:00',
  calendar: { connected: true, windows: [{ start: '06:30', end: '07:00' }, { start: '13:00', end: '13:30' }] },
  forecast: null,
  recentRecords: []
});
assert.strictEqual(morning.options[0].time, '06:30');

console.log('Work-hour-aware suggestion regression checks complete');
