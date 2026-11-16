'use strict';

const assert = require('assert');
const fs = require('fs');

const html = fs.readFileSync('index.html', 'utf8');
assert.match(html, /data-logfit="photo-ocr-confirm"/);
assert.match(html, /data-photo-body-part="어깨"/);
assert.match(html, /record_date: recordDate/);
assert.match(html, /startOcr\(file\);/);
assert.match(html, /운동 부위를 먼저 선택해 주세요/);
assert.match(html, /selectedWeekOffset/);

console.log('PASS photo-only confirmation, strength body-part gate, date OCR, and selected-week balance hooks are present');
