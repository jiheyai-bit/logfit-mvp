'use strict';

const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const html = fs.readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
const context = {
  console, Date, Intl, Array, Number, String, JSON, Math, Object, RegExp,
  setTimeout, clearTimeout,
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  document: { readyState: 'loading', addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, getElementById() { return null; }, createElement() { return {}; }, body: { appendChild() {}, removeChild() {} } },
  URL, Blob,
  window: { matchMedia() { return { matches: false }; }, addEventListener() {} }
};
vm.createContext(context);
vm.runInContext(scripts[0][1], context);

const parser = context.LogFitAppleHealthOcr;
assert.ok(parser);
const result = parser.parse([
  '운동',
  '실외 달리기',
  '10월 28일 (수)',
  '거리 5.02km',
  '시간 1시간 6분 56초',
  '평균 페이스 6분 28초/km',
  '활동 에너지 321kcal',
  '평균 심박수 148bpm'
].join('\n'));

assert.strictEqual(result.activity, '실외 달리기');
assert.strictEqual(result.record_date, '2026-10-28');
assert.strictEqual(result.distance_km, 5.02);
assert.ok(Math.abs(result.duration_min - 66.93333333333333) < 0.000001);
assert.strictEqual(result.pace_sec_per_km, 388);
assert.strictEqual(result.calories, 321);
assert.strictEqual(result.heart_rate_avg, 148);
assert.strictEqual(result.source, 'apple_health_screenshot');
assert.strictEqual(result.confirmation_status, 'pending');

const strength = parser.parse(['기능성 근력 강화 운동', '10월 28일 (수)', '시간 1시간 6분 56초'].join('\n'));
assert.strictEqual(strength.activity, '기능성 근력 강화 운동');
assert.strictEqual(strength.body_part, null);

// Real Apple Health capture: the value sits on the line after its label, and duration is h:mm:ss.
const realCapture = parser.parse([
  '기능성 근력 강화 운동',
  '11월 19일 (목)',
  '운동 세부사항',
  '운동 시간',
  '1:02:54',
  '활동 킬로칼로리',
  '135KCAL',
  '총 킬로칼로리',
  '209KCAL',
  '평균 심박수',
  '99BPM'
].join('\n'));
assert.strictEqual(realCapture.activity, '기능성 근력 강화 운동');
assert.strictEqual(realCapture.record_date, new Date().getFullYear() + '-11-19');
assert.ok(Math.abs(realCapture.duration_min - 62.9) < 0.000001);
assert.strictEqual(realCapture.calories, 135);
assert.strictEqual(realCapture.heart_rate_avg, 99);

// OCR often reads the 2x2 grid row by row, interleaving labels and values across columns.
const gridCapture = parser.parse([
  '기능성 근력 강화 운동',
  '운동 시간 활동 킬로칼로리',
  '1:02:54 135KCAL',
  '총 킬로칼로리 평균 심박수',
  '209KCAL 99BPM'
].join('\n'));
assert.ok(Math.abs(gridCapture.duration_min - 62.9) < 0.000001);
assert.strictEqual(gridCapture.calories, 135);
assert.strictEqual(gridCapture.heart_rate_avg, 99);

// Real Tesseract output of the same capture: "일" got garbled into "(2)" and 운동 into 문동.
const garbledCapture = parser.parse([
  '629 JER,',
  '< 11 월 19 (2) M',
  '기능성 근력 강화 운동',
  'J 오 후 6.54- 오 후 9:57',
  '운동 세 부 사항 >',
  '문 동 시간 활동 킬 로 칼로리',
  '1:02:54 135KCAL',
  '총 킬 로 칼로리 평균 심박수',
  '209KCAL 99BPM'
].join('\n'));
assert.strictEqual(garbledCapture.record_date, new Date().getFullYear() + '-11-19');
assert.ok(Math.abs(garbledCapture.duration_min - 62.9) < 0.000001);
assert.strictEqual(garbledCapture.calories, 135);
assert.strictEqual(garbledCapture.heart_rate_avg, 99);

console.log('PASS Apple Health OCR text becomes a pending structured workout record');
