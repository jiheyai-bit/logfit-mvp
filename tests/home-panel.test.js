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
assert(/pointerenter|mouseenter/.test(html), 'desktop pointer interaction should be handled');
assert(/pointerup|click/.test(html), 'touch/click interaction should be handled');
assert(/data-home-active/.test(html), 'active home card state should be represented');

console.log('Home panel structure and interaction contract verified');
