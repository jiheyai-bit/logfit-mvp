'use strict';

const assert = require('assert');
const { isWeatherQuery, isWeatherOnlyQuery, buildWeatherQueryResponse, createWeatherQueryResponse } = require('../scripts/logfit-weather-query');

assert.strictEqual(isWeatherQuery('오늘 날씨는?'), true);
assert.strictEqual(isWeatherQuery('여의도 한강 근처 날씨 알려줘'), true);
assert.strictEqual(isWeatherOnlyQuery('오늘 날씨는?'), true);
assert.strictEqual(isWeatherOnlyQuery('날씨와 운동기록을 보면 오늘 러닝 괜찮아?'), false);
assert.strictEqual(isWeatherQuery('오늘 러닝 3km 완료'), false);

const suitable = {
  temperature_c: 6,
  precipitation_probability: 0,
  precipitation_mm: 0,
  snowfall_cm: 0,
  wind_speed_kmh: 8,
  cloud_cover_percent: 20,
  location: '여의도 한강 인근',
  forecast_at: '2026-11-08T05:30+09:00',
  source: 'Open-Meteo'
};
const response = buildWeatherQueryResponse(suitable);
assert.match(response, /여의도 한강 인근/);
assert.match(response, /Open-Meteo/);
assert.match(response, /운동 알림 기준: 충족/);

const cold = { ...suitable, temperature_c: 0.7 };
assert.match(buildWeatherQueryResponse(cold), /운동 알림 기준: 미충족/);
assert.match(buildWeatherQueryResponse(cold), /temperature_outside_range/);

console.log('PASS weather questions use the registered Yeouido Hangang forecast and alert criteria');
