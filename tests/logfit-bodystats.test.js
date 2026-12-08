// 신체 기록(body 타입) 회귀 테스트 (합성 데이터만 사용)
// ① "체중 55.2kg 체지방 28% 근육량 23.5kg" 문장이 body 기록 1건으로 파싱된다.
// ② normalize가 body 타입과 수치 필드를 보존한다 (meal로 강등되지 않는다).
// ③ 체중만 적어도 저장되고, 운동 기록 파싱은 영향받지 않는다.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function makeSandbox() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const block = scripts.find((s) => s.includes('function parseLogFitSentence'));
  assert.ok(block, 'parser script block exists');
  const store = {};
  const sandbox = {
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; },
    },
    document: {
      addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
      getElementById: () => null,
      createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, addEventListener() {}, setAttribute() {} }),
      visibilityState: 'visible', body: { appendChild() {} },
    },
    navigator: {},
    window: { addEventListener() {} },
    fetch: () => Promise.reject(new Error('no network in test')),
    console, Intl, Math, Date, JSON, Number, String, Array,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(block, sandbox);
  return sandbox;
}

test('인바디 문장이 body 기록으로 파싱되고 수치가 보존된다', () => {
  const sb = makeSandbox();
  const r = vm.runInContext("parseLogFitSentence('오늘 체중 55.2kg 체지방 28% 근육량 23.5kg')", sb);
  assert.strictEqual(r.records.length, 1);
  const body = r.records[0];
  assert.strictEqual(body.type, 'body');
  assert.strictEqual(body.weight_kg, 55.2);
  assert.strictEqual(body.body_fat_pct, 28);
  assert.strictEqual(body.muscle_kg, 23.5);
  assert.strictEqual(body.completion, 'completed');
});

test('체중만 적어도 body 기록이 되고, kg 단위 표기도 인식한다', () => {
  const sb = makeSandbox();
  const r = vm.runInContext("parseLogFitSentence('몸무게 60.5kg')", sb);
  assert.strictEqual(r.records.length, 1);
  assert.strictEqual(r.records[0].type, 'body');
  assert.strictEqual(r.records[0].weight_kg, 60.5);
});

test('운동·식사 문장 파싱은 body 분기의 영향을 받지 않는다', () => {
  const sb = makeSandbox();
  const r = vm.runInContext("parseLogFitSentence('오늘 점심 김치찌개, 저녁 요가 40분 했어')", sb);
  assert.strictEqual(JSON.stringify(r.records.map((x) => x.type)), '["meal","exercise"]');
  // '근력운동'은 운동이지 신체 기록이 아니다
  const r2 = vm.runInContext("parseLogFitSentence('근력운동 50분 했어')", sb);
  assert.strictEqual(JSON.stringify(r2.records.map((x) => x.type)), '["exercise"]');
});
