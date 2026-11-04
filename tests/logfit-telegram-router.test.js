const assert = require('assert');
const { routeTelegramMessage } = require('../scripts/logfit-telegram-router');

const record = routeTelegramMessage('11월 4일 하체 근력운동 1시간 진행');
assert.strictEqual(record.kind, 'record');
assert.strictEqual(record.status, 'awaiting_confirmation');
assert.match(record.message, /💪 하체 근력운동 · 60분/);

const schedule = routeTelegramMessage('오늘 저녁에 요가할 예정이야');
assert.strictEqual(schedule.kind, 'schedule');
assert.strictEqual(schedule.status, 'awaiting_time_confirmation');
assert.match(schedule.message, /시간/);

const request = routeTelegramMessage('내일 운동 계획 세워줘');
assert.strictEqual(request.kind, 'request');
assert.strictEqual(request.status, 'awaiting_plan_chain');
assert.match(request.message, /계획/);

console.log('PASS Telegram routes record, schedule, and request intents');
