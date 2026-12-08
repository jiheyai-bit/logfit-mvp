const assert = require('assert');
const { computeAvatarState, weekStartOf, WEEK_GOAL_DAYS, STAGES } = require('../scripts/logfit-avatar');

function exercise(date, minutes) {
  return { type: 'exercise', record_date: date, completion: 'completed', duration_min: minutes === undefined ? 30 : minutes };
}

// 주 시작(월요일) 계산
assert.strictEqual(weekStartOf('2026-11-30'), '2026-11-30'); // 월요일 그대로
assert.strictEqual(weekStartOf('2026-12-06'), '2026-11-30'); // 일요일은 그 주 월요일로

// 기록 없음 → 레벨 1, 베네핏 모두 잠김
const empty = computeAvatarState([], '2026-12-01');
assert.strictEqual(empty.level, 1);
assert.strictEqual(empty.achievedWeeks, 0);
assert.ok(empty.benefits.every((benefit) => !benefit.unlocked));

// 운동 1회 → 레벨 1 유지, '시작이 반'만 해제
const started = computeAvatarState([exercise('2026-12-01')], '2026-12-01');
assert.strictEqual(started.level, 1);
assert.strictEqual(started.benefits.find((b) => b.id === 'first-record').unlocked, true);
assert.strictEqual(started.benefits.find((b) => b.id === 'first-week').unlocked, false);

// 한 주 3일 달성 → 레벨 2, 주간 달성 베네핏 해제, 이번 주 달성 표시
const oneWeek = computeAvatarState([exercise('2026-11-30'), exercise('2026-12-01'), exercise('2026-12-02')], '2026-12-02');
assert.strictEqual(oneWeek.level, 2);
assert.strictEqual(oneWeek.achievedWeeks, 1);
assert.strictEqual(oneWeek.streakWeeks, 1);
assert.strictEqual(oneWeek.thisWeek.days, 3);
assert.strictEqual(oneWeek.thisWeek.achieved, true);
assert.strictEqual(oneWeek.benefits.find((b) => b.id === 'first-week').unlocked, true);

// 같은 날 여러 번 운동해도 하루로 센다
const sameDay = computeAvatarState([exercise('2026-12-01'), exercise('2026-12-01'), exercise('2026-12-01')], '2026-12-01');
assert.strictEqual(sameDay.achievedWeeks, 0);

// 미완료·식사 기록은 집계에서 제외
const mixed = computeAvatarState([
  exercise('2026-12-01'),
  { type: 'exercise', record_date: '2026-12-02', completion: 'planned', duration_min: 30 },
  { type: 'meal', record_date: '2026-12-03', completion: 'completed' }
], '2026-12-03');
assert.strictEqual(mixed.thisWeek.days, 1);
assert.strictEqual(mixed.totalMinutes, 30);

// 3주 연속 달성 → 레벨 3, 스트릭 베네핏 해제
function achievedWeek(monday) {
  return [exercise(monday), exercise(addDays(monday, 1)), exercise(addDays(monday, 2))];
}
function addDays(dateString, amount) {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
const threeWeeks = computeAvatarState(
  [...achievedWeek('2026-11-16'), ...achievedWeek('2026-11-23'), ...achievedWeek('2026-11-30')],
  '2026-12-02'
);
assert.strictEqual(threeWeeks.level, 3);
assert.strictEqual(threeWeeks.streakWeeks, 3);
assert.strictEqual(threeWeeks.benefits.find((b) => b.id === 'streak-3').unlocked, true);

// 중간에 쉰 주가 있으면 현재 스트릭은 끊기지만 달성 주 수는 유지
const gap = computeAvatarState(
  [...achievedWeek('2026-11-09'), ...achievedWeek('2026-11-30')],
  '2026-12-02'
);
assert.strictEqual(gap.achievedWeeks, 2);
assert.strictEqual(gap.streakWeeks, 1);

// 10주 달성 → 최고 레벨, 진행도 100%, 다음 레벨 없음
const maxWeeks = [];
for (let i = 0; i < 10; i += 1) maxWeeks.push(...achievedWeek(addDays('2026-09-28', i * 7)));
const maxed = computeAvatarState(maxWeeks, '2026-12-06');
assert.strictEqual(maxed.level, 5);
assert.strictEqual(maxed.next, null);
assert.strictEqual(maxed.progress, 1);
assert.strictEqual(maxed.benefits.find((b) => b.id === 'level-max').unlocked, true);

// 누적 분 베네핏: 10주 × 3일 × 30분 = 900분 → 500분 해제, 1000분 잠김
assert.strictEqual(maxed.totalMinutes, 900);
assert.strictEqual(maxed.benefits.find((b) => b.id === 'minutes-500').unlocked, true);
assert.strictEqual(maxed.benefits.find((b) => b.id === 'minutes-1000').unlocked, false);

// 단계 경계값: 달성 주 수가 정확히 minWeeks일 때 해당 레벨
STAGES.forEach((stage) => {
  const weeks = [];
  for (let i = 0; i < stage.minWeeks; i += 1) weeks.push(...achievedWeek(addDays('2026-01-05', i * 7)));
  const state = computeAvatarState(weeks, '2026-06-01');
  assert.strictEqual(state.level, stage.level, `minWeeks=${stage.minWeeks} → level ${stage.level}`);
});

// 근육 단계: 근력 운동 누적 횟수 0/3/8/15회 경계
function strength(date) {
  return { type: 'exercise', record_date: date, completion: 'completed', exercise_type: '상체 근력운동', duration_min: 40 };
}
const noMuscle = computeAvatarState([exercise('2026-12-01')], '2026-12-01');
assert.strictEqual(noMuscle.muscleLevel, 0);
assert.strictEqual(noMuscle.benefits.find((b) => b.id === 'abs-born').unlocked, false);

const twoPack = computeAvatarState([strength('2026-12-01'), strength('2026-12-01'), strength('2026-12-01')], '2026-12-01');
assert.strictEqual(twoPack.strengthSessions, 3);
assert.strictEqual(twoPack.muscleLevel, 1);
assert.strictEqual(twoPack.benefits.find((b) => b.id === 'abs-born').unlocked, true);

const sixPackRecords = [];
for (let i = 0; i < 15; i += 1) sixPackRecords.push(strength(addDays('2026-11-01', i)));
const sixPack = computeAvatarState(sixPackRecords, '2026-12-01');
assert.strictEqual(sixPack.muscleLevel, 3);

// 요가·러닝만으로는 근육 단계가 오르지 않는다
const cardioOnly = computeAvatarState(
  [exercise('2026-12-01'), { type: 'exercise', record_date: '2026-12-01', completion: 'completed', exercise_type: '요가', duration_min: 60 }],
  '2026-12-01'
);
assert.strictEqual(cardioOnly.muscleLevel, 0);

// 웨이트·스쿼트 등 다양한 표현도 근력으로 인식
const variants = computeAvatarState([
  { type: 'exercise', record_date: '2026-12-01', completion: 'completed', exercise_type: '웨이트', duration_min: 30 },
  { type: 'exercise', record_date: '2026-12-01', completion: 'completed', exercise_type: '스쿼트 100개', duration_min: 20 },
  { type: 'exercise', record_date: '2026-12-01', completion: 'completed', exercise_type: '플랭크', duration_min: 10 }
], '2026-12-01');
assert.strictEqual(variants.strengthSessions, 3);
assert.strictEqual(variants.muscleLevel, 1);

assert.strictEqual(WEEK_GOAL_DAYS, 3);
console.log('PASS avatar levels, streaks, benefits, and boundaries');
