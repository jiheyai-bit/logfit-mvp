const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync('index.html', 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const context = {
  console, Date, Intl, Array, Number, String, JSON, Math, Object, RegExp,
  setTimeout, clearTimeout,
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  document: { readyState: 'loading', addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, getElementById() { return null; }, createElement() { return { click() {}, setAttribute() {} }; }, body: { appendChild() {}, removeChild() {} } },
  URL, Blob
};
vm.createContext(context);
vm.runInContext(script, context);

assert.ok(context.LogFitWeeklyPlan, 'weekly plan parser must be exposed');
const parsed = context.LogFitWeeklyPlan.parse(
  '이번주 계획은 월,수,목 요가 3회, 금, 일요일 러닝2회, 월, 화, 금 근력운동 3회',
  new Date('2026-11-16T00:00:00+09:00')
);
assert.strictEqual(parsed.intent, 'planned');
assert.strictEqual(parsed.week_start, '2026-11-16');
assert.strictEqual(parsed.plans.length, 8);
assert.deepStrictEqual(JSON.parse(JSON.stringify(parsed.plans.map((plan) => [plan.plan_date, plan.activity_name]))), [
  ['2026-11-16', '요가'],
  ['2026-11-18', '요가'],
  ['2026-11-19', '요가'],
  ['2026-11-20', '러닝'],
  ['2026-11-22', '러닝'],
  ['2026-11-16', '근력운동'],
  ['2026-11-17', '근력운동'],
  ['2026-11-20', '근력운동']
]);

const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'logfit-weekly-plan-'));
process.env.LOGFIT_RUNTIME_DIR = runtime;
delete require.cache[require.resolve('../scripts/logfit-bridge')];
const { saveDashboardPlan, readState } = require('../scripts/logfit-bridge');
const saved = saveDashboardPlan({ text: parsed.raw_text, plans: parsed.plans });
assert.strictEqual(saved.saved, 8);
const state = readState();
const items = state.plans.flatMap((plan) => plan.items || []).filter((item) => item.date >= '2026-11-16' && item.date <= '2026-11-22');
assert.strictEqual(items.length, 8);
assert.deepStrictEqual(JSON.parse(JSON.stringify(items.map((item) => [item.date, item.activity]))), JSON.parse(JSON.stringify(parsed.plans.map((plan) => [plan.plan_date, plan.activity_name]))));
fs.rmSync(runtime, { recursive: true, force: true });

console.log('PASS weekly plan expands weekdays and saves eight items in the requested KST week');
