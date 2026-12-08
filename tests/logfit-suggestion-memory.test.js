const assert = require('assert');
const { handleTelegramResponse } = require('../scripts/logfit-response');

const state = {
  events: [{
    event_id: 'suggestion-memory-test',
    event_type: 'decision_log',
    metadata: {
      kind: 'request',
      status: 'awaiting_user_approval',
      suggestion: {
        suggestion_id: 'memory-suggestion-1',
        created_at: '2026-11-27T00:00:00.000Z',
        response: 'none',
        options: [{ label: '1안', date: '2026-11-27', time: '10:00', activity: '요가', duration_min: 30, indoor: true }]
      }
    }
  }],
  plans: [],
  memory_rules: []
};

const result = handleTelegramResponse('1안 승인', state, new Date('2026-11-27T01:00:00.000Z'), { registerCron: () => null });
assert.strictEqual(result.status, 'accepted');
assert.strictEqual(result.state.memory_rules.length, 1, 'approving a suggestion should create a learned preference');
assert.match(result.state.memory_rules[0].rule, /요가/);

console.log('Suggestion approval memory regression check complete');
