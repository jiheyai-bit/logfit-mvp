const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'logfit-suggestion-'));
  process.env.LOGFIT_RUNTIME_DIR = runtimeDir;
  const { ensureDashboardSuggestion } = require('../scripts/logfit-bridge');
  const input = { date: '2026-11-27', now: '2026-11-27T09:00:00+09:00', text: '오늘 운동 추천해줘' };
  fs.writeFileSync(path.join(runtimeDir, 'state.json'), JSON.stringify({
    events: [{ metadata: { status: 'awaiting_user_approval', suggestion: { suggestion_id: 'old', response: 'none', options: [{ date: '2026-11-27', time: '13:00', activity: '러닝' }] } } }],
    records: [], plans: []
  }));
  const dependencies = {
    getCalendar: async () => ({ connected: false, windows: [{ start: '10:00', end: '10:30' }, { start: '11:00', end: '11:30' }] }),
    getWeather: async () => null
  };

  const first = await ensureDashboardSuggestion(input, dependencies);
  assert.strictEqual(first.created, true, 'today suggestion should be created when none exists');
  assert.strictEqual(first.suggestion.response, 'none');
  assert.strictEqual(first.suggestion.options[0].date, '2026-11-27');
  assert.ok(first.suggestion.options.every((option) => option.time >= '18:00' || (option.time >= '06:30' && option.time < '07:00')));
  const stateAfterReplacement = JSON.parse(fs.readFileSync(path.join(runtimeDir, 'state.json'), 'utf8'));
  assert.strictEqual(stateAfterReplacement.events[0].metadata.suggestion.response, 'rejected');

  const second = await ensureDashboardSuggestion(input, dependencies);
  assert.strictEqual(second.created, false, 'reloading should not duplicate today suggestion');
  assert.strictEqual(second.suggestion.suggestion_id, first.suggestion.suggestion_id);
  console.log('Dashboard suggestion creation is idempotent');
})().catch((error) => { console.error(error); process.exitCode = 1; });
