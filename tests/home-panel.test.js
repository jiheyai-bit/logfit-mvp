const fs = require('fs');
const assert = require('assert');

const html = fs.readFileSync('index.html', 'utf8');

assert(html.includes('class="panel home-panel" data-tab-panel="home"'), 'home panel should have a dedicated home-panel class');
assert(html.includes('data-home-card="coach"'), 'coach card should be addressable');
assert(html.includes('data-home-card="today"'), 'today records card should be addressable');
assert(html.includes('data-home-card="availability"'), 'availability card should be addressable');
assert(html.includes('data-home-card-toggle="coach"'), 'coach card should expose a touch/focus control');
assert(html.includes('data-home-card-toggle="today"'), 'today card should expose a touch/focus control');
assert(html.includes('data-home-card-toggle="availability"'), 'availability card should expose a touch/focus control');
assert(/function bindHomeCards\(\)/.test(html), 'home card interaction binding should exist');
// 호버 자동 펼침은 b82에서 제거 — 닫기 직후 레이아웃 이동으로 다시 펼쳐지는 혼란을 막는다.
assert(!/addEventListener\('pointerenter'|addEventListener\('mouseenter'/.test(html), 'home cards must not auto-expand on hover');
assert(/pointerup|click/.test(html), 'touch/click interaction should be handled');
assert(/data-home-active/.test(html), 'active home card state should be represented');

console.log('Home panel structure and interaction contract verified');
