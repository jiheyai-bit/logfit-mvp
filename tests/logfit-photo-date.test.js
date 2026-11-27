const fs = require('fs');
const assert = require('assert');

const html = fs.readFileSync('index.html', 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const context = { console, globalThis: {} };
new Function('globalThis', script)(context.globalThis);
const parse = context.globalThis.LogFitAppleHealthOcr.parse;

assert.strictEqual(
  parse('운동 시간\n34분\n평균 심박수 135bpm', '20261124.png').record_date,
  '2026-11-24',
  'OCR filename date should populate the review date'
);
assert.strictEqual(
  parse('2026/11/24\n운동 시간\n34분').record_date,
  '2026-11-24',
  'slash-separated OCR date should populate the review date'
);

assert.strictEqual(
  parse('2026/11/24\n요가\n운동 시간\n34분').activity,
  '요가',
  'OCR should recognize yoga as the exercise type'
);

console.log('OCR date extraction regression checks complete');
