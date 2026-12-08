const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
const context = {
  console, Date, Intl, Array, Number, String, JSON, Math, Object, RegExp,
  setTimeout, clearTimeout,
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  document: { readyState: 'loading', addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, getElementById() { return null; }, createElement() { return {}; }, body: { appendChild() {}, removeChild() {} } },
  window: { matchMedia() { return null; }, addEventListener() {} }, URL, Blob
};
vm.createContext(context);
scripts.forEach((script) => vm.runInContext(script, context));

assert.strictEqual(context.classifyLogFitInput('월요일 근력운동 제외해줘').kind, 'plan_change');
const change = context.parseLogFitPlanChangeIntent('월요일 근력운동 제외해줘', new Date('2026-11-17T00:00:00+09:00'));
assert.strictEqual(change.action, 'remove');
assert.strictEqual(change.plan_date, '2026-11-16');
assert.strictEqual(change.activity_name, '근력운동');

const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'logfit-plan-change-'));
process.env.LOGFIT_RUNTIME_DIR = runtime;
delete require.cache[require.resolve('../scripts/logfit-bridge')];
const { removeDashboardPlan, writeState, readState } = require('../scripts/logfit-bridge');
writeState({ plans: [{ plan_id: 'plan-2026-11-16', week_start: '2026-11-16', items: [
  { item_id: 'strength-mon', date: '2026-11-16', activity: '근력운동', status: 'planned' },
  { item_id: 'yoga-mon', date: '2026-11-16', activity: '요가', status: 'planned' }
] }], records: [], events: [] });
const result = removeDashboardPlan({ text: '월요일 근력운동 제외해줘', change: change });
assert.strictEqual(result.removed, 1);
const remaining = readState().plans.flatMap((plan) => plan.items || []);
assert.deepStrictEqual(remaining.map((item) => item.activity), ['요가']);
fs.rmSync(runtime, { recursive: true, force: true });

console.log('PASS app plan-change intent removes only the requested planned workout');
