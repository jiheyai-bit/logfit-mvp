const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const html = fs.readFileSync('index.html', 'utf8');
assert.match(html, /data-logfit=["']voice-input-trigger["']/);
assert.match(html, /SpeechRecognition/);
assert.match(html, /webkitSpeechRecognition/);
assert.match(html, /음성 인식 결과를 확인/);
assert.match(html, /type=["']button["'][^>]+data-logfit=["']voice-input-trigger["']/);

const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
const context = {
  console, Date, Intl, Array, Number, String, JSON, Math, Object, RegExp,
  document: { querySelector() { return null; }, getElementById() { return null; }, addEventListener() {} },
  window: { matchMedia() { return null; }, addEventListener() {} },
  localStorage: { getItem() { return null; }, setItem() {} }
};
vm.createContext(context);
scripts.forEach((script) => vm.runInContext(script, context));
assert.ok(context.LogFitVoiceInput, 'voice input adapter must be exposed');
assert.strictEqual(context.LogFitVoiceInput.supported({}), false);

console.log('PASS voice input exposes a guarded recognition adapter and editable result flow');
