'use strict';

const assert = require('assert');
const fs = require('fs');

const html = fs.readFileSync('index.html', 'utf8');

assert.match(html, /data-logfit="photo-input-trigger"/);
assert.match(html, /aria-label="운동 결과 사진 추가"/);
assert.match(html, /id="logfit-photo-input"/);
assert.match(html, /accept="image\/\*"/);
assert.match(html, /capture="environment"/);
assert.match(html, /data-logfit="photo-preview"/);

console.log('PASS photo input exposes a mobile camera capture and preview target');
