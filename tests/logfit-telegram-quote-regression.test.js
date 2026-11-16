'use strict';

const assert = require('assert');
const { routeTelegramMessage } = require('../scripts/logfit-telegram-router');

const result = routeTelegramMessage('[Replying to: "Cronjob Response: LogFit 한강 5km 공복 유산소 날씨 알림"]\n어제 운동 기록을 체크하고 내게 제안해줘');
assert.strictEqual(result.kind, 'request');
assert.strictEqual(result.records, undefined);

console.log('PASS Telegram quoted weather text is not routed as an exercise record');
