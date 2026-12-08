// 실패 방지 안전장치 회귀 테스트 (합성 데이터만 사용)
// ① "할게"(계획 의사)만으로 완료 기록이 저장되지 않는다 — 완료는 명시적 completePlan에서만.
// ② 제안 응답 3버튼의 저장 경로: keep → 계획 등록, rest → 휴식 기록.
// ③ 삭제·복원·수정은 updated_at 타임스탬프를 남긴다 (기기 간 "나중 수정 승리" 병합의 전제).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function makeSandbox() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const block = scripts.find((s) => s.includes('function parseLogFitPlanIntent'));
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
    fetch: () => Promise.reject(new Error('no network in test')),
    console, setInterval: () => 0, setTimeout: () => 0,
    crypto: { randomUUID: () => 'id-' + Math.random().toString(36).slice(2, 10) },
    Date, JSON, Math, Array, Object, String, Number, RegExp, Promise, Map, Set,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(block, sandbox);
  return { sandbox, store };
}

const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

test('계획 의사("할게")만으로는 완료 기록이 저장되지 않는다', () => {
  const { sandbox, store } = makeSandbox();
  const S = sandbox.LogFitSchedules;
  S.savePlan({ activity_type: 'exercise', activity_name: '요가', plan_date: today, time_label: '저녁', duration_min: 40, raw_text: '오늘 저녁에 요가 할게' });
  const schedules = JSON.parse(store['logfit.schedules.v1'] || '[]');
  const records = JSON.parse(store['logfit.records.v1'] || '[]');
  assert.strictEqual(schedules.length, 1);
  assert.strictEqual(schedules[0].status, 'scheduled'); // 완료 아님
  assert.strictEqual(records.length, 0); // 기록 없음
  // 명시적 완료 처리 후에만 기록이 생긴다
  S.completePlan(schedules[0].schedule_id);
  const after = JSON.parse(store['logfit.records.v1'] || '[]');
  assert.strictEqual(after.length, 1);
  assert.strictEqual(JSON.parse(store['logfit.schedules.v1'])[0].status, 'completed');
});

test('제안 응답: keep → 계획 등록(scheduled), rest → 휴식 기록(completed)', () => {
  const { sandbox, store } = makeSandbox();
  sandbox.LogFitSchedules.savePlan({ activity_type: 'exercise', activity_name: '러닝', plan_date: today, time_label: '아침', duration_min: 60, raw_text: 'AI 오늘 제안(그대로): 아침 러닝' });
  sandbox.LogFitRecords.saveConfirmed([{ type: 'rest', raw_text: '오늘 쉬기 (제안 응답)', item: '휴식', record_date: today, completion: 'completed' }]);
  const schedules = JSON.parse(store['logfit.schedules.v1']);
  const records = JSON.parse(store['logfit.records.v1']);
  assert.strictEqual(schedules[0].status, 'scheduled');
  assert.strictEqual(schedules[0].expected_duration_min, 60);
  assert.strictEqual(records[0].type, 'rest');
  assert.strictEqual(records[0].completion, 'completed');
});

test('못 했어요(skipPlan) → skipped, 대기 목록에서 제외되고 완료로 저장되지 않는다', () => {
  const { sandbox, store } = makeSandbox();
  const S = sandbox.LogFitSchedules;
  S.savePlan({ activity_type: 'exercise', activity_name: '요가', plan_date: today, time_label: '저녁', duration_min: 30, raw_text: '테스트' });
  const sid = JSON.parse(store['logfit.schedules.v1'])[0].schedule_id;
  S.skipPlan(sid);
  const s = JSON.parse(store['logfit.schedules.v1'])[0];
  assert.strictEqual(s.status, 'skipped');
  assert.strictEqual(JSON.parse(store['logfit.records.v1'] || '[]').length, 0);
  const pending = [s].filter((x) => x.status !== 'completed' && x.status !== 'cancelled' && x.status !== 'skipped');
  assert.strictEqual(pending.length, 0);
});

test('삭제·복원·수정은 updated_at을 남긴다 (나중 수정 승리 병합의 전제)', () => {
  const { sandbox, store } = makeSandbox();
  const R = sandbox.LogFitRecords;
  R.saveConfirmed([{ type: 'exercise', raw_text: '합성 기록', item: '요가', duration_min: 30, record_date: today, completion: 'completed' }]);
  const id = JSON.parse(store['logfit.records.v1'])[0].id;
  R.remove(id);
  let rec = JSON.parse(store['logfit.records.v1'])[0];
  assert.strictEqual(rec.deleted, true);
  assert.ok(rec.deleted_at, 'deleted_at 존재');
  assert.strictEqual(rec.updated_at, rec.deleted_at);
  R.restore(id);
  rec = JSON.parse(store['logfit.records.v1'])[0];
  assert.ok(!rec.deleted_at, '복원 후 deleted_at 제거');
  assert.ok(rec.updated_at, '복원도 updated_at 갱신');
  R.updateDuration(id, 45);
  rec = JSON.parse(store['logfit.records.v1'])[0];
  assert.strictEqual(rec.duration_min, 45);
  assert.ok(Date.parse(rec.updated_at) > 0, '수정 updated_at 유효한 시각');
});
