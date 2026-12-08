const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync('index.html', 'utf8');

assert(html.includes('data-logfit="photo-save-status"'), 'photo confirmation needs a visible save status near the button');
assert(/confirm\.textContent\s*=\s*['"]저장 중/.test(html), 'confirmation should show saving state on the button');
assert(html.includes('저장 완료'), 'confirmation should show saved state on the button');
assert(/confirm\.disabled\s*=\s*false/.test(html), 'confirmation should be retryable after a save failure');

console.log('Photo confirmation feedback contract verified');
