'use strict';

const { appendEvent } = require('./logfit-bridge');

const input = JSON.parse(process.argv[2] || '{}');
appendEvent({
  schedule_id: input.schedule_id || 'telegram-inbox',
  event_type: input.event_type || 'telegram_message',
  occurred_at: input.occurred_at || new Date().toISOString(),
  metadata: input.metadata || { text: String(input.text || '').slice(0, 1000) }
});
process.stdout.write('{"saved":true}\n');
