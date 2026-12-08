const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync('index.html', 'utf8');

assert(/function response\(text, pendingId\)/.test(html), 'response should accept a pending suggestion id');
assert(/pending_id\s*:\s*pendingId/.test(html), 'response should send pending_id to the bridge');
assert(/data-pending-id/.test(html), 'suggestion buttons should carry the pending suggestion id');
assert(/response\(b\.dataset\.response\s*,\s*b\.dataset\.pendingId\)/.test(html), 'suggestion click should target its own pending item');

console.log('Suggestion approval target contract verified');
