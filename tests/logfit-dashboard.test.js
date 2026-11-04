const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');

assert.match(html, /한 문장으로 기록하거나 요청/);
assert.match(html, /id="logfit-decision-log"/);
assert.match(html, /오늘의 판단 로그/);
assert.match(html, /id="logfit-next-suggestion"/);
assert.match(html, /다음 제안/);
assert.match(html, /id="logfit-coaching-metrics"/);
assert.match(html, /제안 N건/);
assert.match(html, /id="logfit-health-summary"/);
assert.match(html, /최근 4주/);
assert.match(html, /승인|대안|거절/);

console.log('PASS coach-agent dashboard structure');
