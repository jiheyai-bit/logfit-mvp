const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'logfit-photo-bridge-'));
process.env.LOGFIT_RUNTIME_DIR = runtimeDir;
const { saveDashboardRecords } = require('../scripts/logfit-bridge');

const result = saveDashboardRecords({
  text: '운동 시간\n45분\n활동 킬로칼로리 82KCAL\n평균 심박수 788BPM\n요가',
  records: [{
    type: 'exercise',
    raw_text: '운동 시간\n45분\n활동 킬로칼로리 82KCAL\n평균 심박수 788BPM\n요가',
    record_date: '2026-11-26',
    exercise_type: '운동',
    activity_name: '운동',
    duration_min: 45,
    source: 'photo_ocr',
    completion: 'completed',
    status: 'completed'
  }]
});

assert.strictEqual(result.saved, 1, 'photo OCR record should be saved even when OCR text contains 운동 시간');
console.log('Photo OCR bridge save regression check complete');
