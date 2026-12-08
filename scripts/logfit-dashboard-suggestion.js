'use strict';

const { buildPlanSuggestion } = require('./logfit-plan-chain');
const { getCalendarWindows } = require('./logfit-calendar');

function kstToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

async function createDashboardSuggestion(input = {}, dependencies = {}) {
  const date = input.date || kstToday(input.now ? new Date(input.now) : new Date());
  const calendar = dependencies.getCalendar
    ? await dependencies.getCalendar(date)
    : getCalendarWindows(date, { day_start: '05:30', day_end: '21:30', duration_min: 30, buffer_min: 15, step_min: 15 });
  const window = calendar && calendar.windows && calendar.windows[0];
  const forecast = dependencies.getWeather ? await dependencies.getWeather(date, window) : null;
  const state = input.state || { records: [] };
  const suggestion = buildPlanSuggestion({ date, now: input.now ? new Date(input.now) : new Date(), calendar, forecast, recentRecords: state.records || [], inputText: input.text || '' });
  return { suggestion, date, steps: [
    { step: 'calendar', status: calendar && calendar.connected !== false ? 'executed' : 'fallback' },
    { step: 'weather', status: forecast ? 'executed' : 'fallback' },
    { step: 'recent_records', status: 'executed', count: (state.records || []).length },
    { step: 'suggestion', status: 'proposed' }
  ] };
}

module.exports = { createDashboardSuggestion, kstToday };
