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

assert.strictEqual(typeof context.LogFitPhotoRequest, 'object');
assert.strictEqual(context.LogFitPhotoRequest.isRequest('운동결과 확인해줘'), true);
assert.strictEqual(context.LogFitPhotoRequest.isRequest('운동 결과 확인해 줘'), true);
assert.strictEqual(context.LogFitPhotoRequest.isRequest('오늘 러닝 5km 했어'), false);
assert.match(html, /data-logfit="photo-ocr-status"/);

console.log('PASS workout-result requests are recognized and expose an OCR status target');
