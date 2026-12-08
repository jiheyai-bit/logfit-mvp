'use strict';

const assert = require('assert');
const fs = require('fs');

const html = fs.readFileSync('index.html', 'utf8');

assert.match(html, /tesseract\.min\.js/);
assert.match(html, /data-logfit="photo-ocr-result"/);
assert.match(html, /data-logfit="photo-ocr-confirm"/);
assert.match(html, /사진에서 운동 기록을 읽는 중/);
assert.match(html, /OCR 완료 · 확인 필요/);
assert.match(html, /LogFitPhotoOcr/);
assert.match(html, /photoOcrStarted/);

console.log('PASS photo attachment has a real OCR engine hook and result card target');
