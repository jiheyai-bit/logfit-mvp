// LogFit 아바타·베네핏: 운동 기록으로 레벨과 보상을 계산한다.
// 브라우저(window.LogFitAvatar)와 Node(require) 양쪽에서 쓴다.
(function (global) {
  'use strict';

  var WEEK_GOAL_DAYS = 3; // 주간 목표: 운동한 날 수 (logfit-weekly-goal.js의 GOAL과 맞춤)

  var STAGES = [
    { level: 1, minWeeks: 0, name: '새싹', title: '이제 시작이에요' },
    { level: 2, minWeeks: 1, name: '걸음마', title: '한 주를 해냈어요' },
    { level: 3, minWeeks: 3, name: '꾸준러', title: '습관이 자리 잡는 중' },
    { level: 4, minWeeks: 6, name: '탄탄', title: '몸이 달라지고 있어요' },
    { level: 5, minWeeks: 10, name: '몸짱', title: '최고 단계 달성!' }
  ];

  function isCompletedExercise(record) {
    return Boolean(record && record.type === 'exercise' && record.completion === 'completed' && /^\d{4}-\d{2}-\d{2}$/.test(String(record.record_date || '')));
  }

  function isStrengthExercise(record) {
    var name = String((record && (record.exercise_type || record.activity_name || record.item || record.raw_text)) || '');
    return /근력|웨이트|헬스|스쿼트|푸시업|팔굽혀|플랭크|데드리프트|벤치|런지|덤벨|바벨|strength|weight/i.test(name);
  }

  // 월요일 시작 주의 첫 날짜(YYYY-MM-DD). 날짜 문자열은 KST 기준으로 이미 확정돼 있다.
  function weekStartOf(dateString) {
    var date = new Date(dateString + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    return date.toISOString().slice(0, 10);
  }

  function addDays(dateString, amount) {
    var date = new Date(dateString + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + amount);
    return date.toISOString().slice(0, 10);
  }

  function computeAvatarState(records, today) {
    // 소프트 삭제된 기록(deleted)은 모든 집계에서 제외한다.
    var list = Array.isArray(records) ? records.filter(function (record) { return record && !record.deleted && isCompletedExercise(record); }) : [];
    var weeks = {}; // weekStart -> { days: Set 대용 객체, minutes }
    var totalMinutes = 0;
    list.forEach(function (record) {
      var weekStart = weekStartOf(record.record_date);
      var bucket = weeks[weekStart] || (weeks[weekStart] = { days: {}, minutes: 0 });
      bucket.days[record.record_date] = true;
      bucket.minutes += Number(record.duration_min) > 0 ? Number(record.duration_min) : 0;
      totalMinutes += Number(record.duration_min) > 0 ? Number(record.duration_min) : 0;
    });

    var currentWeekStart = weekStartOf(today);
    var achievedWeeks = 0;
    Object.keys(weeks).forEach(function (weekStart) {
      if (weekStart <= currentWeekStart && Object.keys(weeks[weekStart].days).length >= WEEK_GOAL_DAYS) achievedWeeks += 1;
    });

    function weekAchieved(weekStart) {
      return Boolean(weeks[weekStart] && Object.keys(weeks[weekStart].days).length >= WEEK_GOAL_DAYS);
    }

    // 현재 스트릭: 이번 주(달성했으면 포함) 또는 지난주부터 거슬러 센다.
    var streakWeeks = 0;
    var cursor = weekAchieved(currentWeekStart) ? currentWeekStart : addDays(currentWeekStart, -7);
    while (weekAchieved(cursor)) { streakWeeks += 1; cursor = addDays(cursor, -7); }

    // 최장 스트릭 (베네핏 판정용)
    var maxStreakWeeks = 0;
    Object.keys(weeks).sort().forEach(function (weekStart) {
      if (!weekAchieved(weekStart)) return;
      var run = 1;
      var back = addDays(weekStart, -7);
      while (weekAchieved(back)) { run += 1; back = addDays(back, -7); }
      if (run > maxStreakWeeks) maxStreakWeeks = run;
    });

    var stage = STAGES[0];
    STAGES.forEach(function (candidate) { if (achievedWeeks >= candidate.minWeeks) stage = candidate; });
    var next = STAGES[STAGES.indexOf(stage) + 1] || null;
    var progress = next ? Math.min(1, (achievedWeeks - stage.minWeeks) / (next.minWeeks - stage.minWeeks)) : 1;

    var thisWeekBucket = weeks[currentWeekStart] || { days: {}, minutes: 0 };
    var thisWeekDays = Object.keys(thisWeekBucket.days).length;

    // 근육 단계: 근력 운동 누적 횟수로 복근·우람함이 성장한다.
    var strengthSessions = list.filter(isStrengthExercise).length;
    var muscleLevel = strengthSessions >= 15 ? 3 : strengthSessions >= 8 ? 2 : strengthSessions >= 3 ? 1 : 0;

    var benefits = [
      { id: 'first-record', label: '시작이 반', desc: '첫 운동을 기록했어요', unlocked: list.length > 0 },
      { id: 'first-week', label: '주간 달성', desc: '한 주 목표(' + WEEK_GOAL_DAYS + '일)를 채웠어요 · 좋아하는 간식으로 보상하세요!', unlocked: achievedWeeks >= 1 },
      { id: 'streak-3', label: '꾸준함의 증명', desc: '3주 연속 달성 · 새 운동용품을 선물할 자격 충분!', unlocked: maxStreakWeeks >= 3 },
      { id: 'abs-born', label: '복근 탄생', desc: '근력 운동 3회 달성 · 복근이 보이기 시작!', unlocked: muscleLevel >= 1 },
      { id: 'minutes-500', label: '500분 클럽', desc: '누적 운동 500분 돌파', unlocked: totalMinutes >= 500 },
      { id: 'minutes-1000', label: '1000분 클럽', desc: '누적 운동 1000분 돌파 · 하루 호캉스 어때요?', unlocked: totalMinutes >= 1000 },
      { id: 'level-max', label: '몸짱 등극', desc: '최고 레벨 달성 · 바디프로필 찍을 때!', unlocked: achievedWeeks >= STAGES[STAGES.length - 1].minWeeks }
    ];

    return {
      level: stage.level,
      stageName: stage.name,
      stageTitle: stage.title,
      achievedWeeks: achievedWeeks,
      streakWeeks: streakWeeks,
      maxStreakWeeks: maxStreakWeeks,
      totalMinutes: totalMinutes,
      strengthSessions: strengthSessions,
      muscleLevel: muscleLevel,
      thisWeek: { days: thisWeekDays, goal: WEEK_GOAL_DAYS, minutes: thisWeekBucket.minutes, achieved: thisWeekDays >= WEEK_GOAL_DAYS },
      next: next ? { level: next.level, name: next.name, weeksNeeded: next.minWeeks - achievedWeeks } : null,
      progress: progress,
      benefits: benefits
    };
  }

  var api = { WEEK_GOAL_DAYS: WEEK_GOAL_DAYS, STAGES: STAGES, computeAvatarState: computeAvatarState, weekStartOf: weekStartOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.LogFitAvatar = api;
})(typeof window !== 'undefined' ? window : globalThis);
