'use strict';

const assert = require('assert');
const { createDashboardSuggestion } = require('../scripts/logfit-dashboard-suggestion');

(async () => {
  const result = await createDashboardSuggestion({
    date: '2026-11-17',
    now: '2026-11-17T07:25:00+09:00',
    text: '오늘 운동 추천해줘',
    state: { records: [{ record_date: '2026-11-16', type: 'exercise', exercise_type: '하체 근력운동', completion: 'completed' }] }
  }, {
    getCalendar: async () => ({ connected: true, windows: [{ start: '06:00', end: '06:30' }, { start: '07:30', end: '08:00' }] }),
    getWeather: async () => ({ temperature_c: 12, precipitation_probability: 0, precipitation_mm: 0, snowfall_cm: 0, wind_speed_kmh: 8, forecast_at: '2026-11-17T06:00+09:00', source: 'test' })
  });
  assert.strictEqual(result.suggestion.status, 'awaiting_user_approval');
  assert.strictEqual(result.suggestion.options.length, 2);
  assert.match(result.suggestion.reason, /최근 7일 횟수/);
  assert.strictEqual(result.suggestion.options[0].date, '2026-11-17');
  assert.strictEqual(result.suggestion.options[0].time, '18:30');
  assert.notStrictEqual(result.suggestion.options[0].time, '13:00');
  console.log('PASS dashboard suggestion uses recent records, calendar, weather, and approval gate');
})().catch((error) => { console.error(error); process.exitCode = 1; });
