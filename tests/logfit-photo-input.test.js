'use strict';

const assert = require('assert');
const fs = require('fs');

const html = fs.readFileSync('index.html', 'utf8');

assert.match(html, /data-logfit="photo-input-trigger"/);
assert.match(html, /aria-label="운동 결과 사진 추가"/);
assert.match(html, /id="logfit-photo-input"/);
assert.match(html, /accept="image\/\*"/);
// capture 속성이 있으면 iOS가 앨범 선택 없이 카메라만 띄우므로, 없어야 한다 (b20).
assert.doesNotMatch(html, /id="logfit-photo-input"[^>]*capture=/);
assert.match(html, /data-logfit="photo-preview"/);

console.log('PASS photo input allows album selection (no forced camera capture) and exposes a preview target');
