'use strict';

const { evaluateForecast, fetchForecast } = require('./logfit-weather-alert');

const WEATHER_QUERY_PATTERN = /(날씨|기온|강수|비\s*와|눈\s*와|바람|구름)/i;
const EXERCISE_REQUEST_PATTERN = /(운동|러닝|달리|조깅|요가|추천|계획|괜찮)/i;

function isWeatherQuery(text) {
  return WEATHER_QUERY_PATTERN.test(String(text || ''));
}

function isWeatherOnlyQuery(text) {
  const value = String(text || '');
  return isWeatherQuery(value) && !EXERCISE_REQUEST_PATTERN.test(value);
}

function buildWeatherQueryResponse(forecast) {
  const decision = evaluateForecast(forecast);
  const time = String(forecast.forecast_at || '').slice(11, 16) || '05:30';
  const reason = decision.suitable ? '충족' : `미충족 (${decision.reasons.join(', ')})`;
  return [
    `여의도 한강 인근 ${time} 날씨예요.`,
    `기온 ${forecast.temperature_c}℃ · 강수확률 ${forecast.precipitation_probability}% · 강수량 ${forecast.precipitation_mm}mm · 바람 ${forecast.wind_speed_kmh}km/h · 구름량 ${forecast.cloud_cover_percent}%`,
    `운동 알림 기준: ${reason}`,
    `출처: ${forecast.source || 'Open-Meteo'} · 위치: ${forecast.location || '여의도 한강 인근'}`
  ].join('\n');
}

async function createWeatherQueryResponse(now = new Date()) {
  const forecast = await fetchForecast(globalThis.fetch, now);
  return buildWeatherQueryResponse(forecast);
}

if (require.main === module) {
  const input = JSON.parse(process.argv[2] || '{}');
  createWeatherQueryResponse(input.now ? new Date(input.now) : new Date())
    .then((message) => process.stdout.write(JSON.stringify({ kind: 'weather_query', status: 'handled', message }) + '\n'))
    .catch((error) => {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 1;
    });
}

module.exports = { isWeatherQuery, isWeatherOnlyQuery, buildWeatherQueryResponse, createWeatherQueryResponse };
