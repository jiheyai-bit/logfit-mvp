'use strict';

const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const html = fs.readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
const script = scripts[1][1];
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
vm.runInContext(script, context);

const navigation = context.LogFitWeekNavigation;
assert.ok(navigation);
assert.strictEqual(navigation.weekStartForOffset(new Date('2026-11-11T03:00:00Z'), 0), '2026-11-09');
assert.strictEqual(navigation.weekStartForOffset(new Date('2026-11-11T03:00:00Z'), -1), '2026-11-02');
assert.strictEqual(navigation.weekRangeLabel('2026-11-02'), '11. 2. (월) ~ 11. 8. (일)');

console.log('PASS weekly navigation resolves current and previous KST week ranges');
