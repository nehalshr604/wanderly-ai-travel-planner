// Weather data comes from Open-Meteo (free, no API key).
// Open-Meteo's license requires attribution, which is shown in the app.

const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';

// ---------- Date helpers (all dates are YYYY-MM-DD strings) ----------
const MS_PER_DAY = 86400000;
const parseIso = (s) => new Date(`${s}T00:00:00Z`);
const toIso = (d) => d.toISOString().slice(0, 10);

export const addDays = (iso, n) => toIso(new Date(parseIso(iso).getTime() + n * MS_PER_DAY));

const addYears = (iso, n) => {
  const d = parseIso(iso);
  d.setUTCFullYear(d.getUTCFullYear() + n);
  return toIso(d);
};

// "Today" in Indian time, so the date does not slip by a day on the server
export const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

// Checks the start date sent by the user. Returns { value } or { error }.
export function parseStartDate(value) {
  const today = todayIso();
  if (value === undefined || value === null || value === '') return { value: today };

  const s = String(value);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(s) && toIso(parseIso(s)) === s;
  if (!valid) return { error: 'Please choose a valid start date.' };
  if (s < today) return { error: 'The start date cannot be in the past.' };
  if (s > addDays(today, 365)) return { error: 'Please choose a date within the next year.' };
  return { value: s };
}

// ---------- Weather codes (WMO) to an icon and a short label ----------
function describe(code) {
  if (code === 0) return { icon: 'clear_day', label: 'Clear' };
  if (code === 1 || code === 2) return { icon: 'partly_cloudy_day', label: 'Partly cloudy' };
  if (code === 3) return { icon: 'cloud', label: 'Overcast' };
  if (code === 45 || code === 48) return { icon: 'foggy', label: 'Foggy' };
  if (code >= 51 && code <= 57) return { icon: 'rainy', label: 'Drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { icon: 'rainy', label: 'Rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { icon: 'weather_snowy', label: 'Snow' };
  if (code >= 95) return { icon: 'thunderstorm', label: 'Thunderstorm' };
  return { icon: 'cloud', label: 'Cloudy' };
}

async function getJson(url, params) {
  const res = await fetch(`${url}?${new URLSearchParams(params)}`, {
    signal: AbortSignal.timeout(10000), // give up after 10 seconds
  });
  if (!res.ok) throw new Error(`Weather service error ${res.status}`);
  return res.json();
}

// "Jaipur, India" -> coordinates. Uses the part after the comma to pick the right place.
async function geocode(destination) {
  const [name, ...rest] = destination.split(',');
  const hint = rest.join(' ').trim().toLowerCase();

  const data = await getJson(GEO_URL, { name: name.trim(), count: 5, language: 'en', format: 'json' });
  const results = data.results || [];
  if (results.length === 0) return null;

  const match = hint
    ? results.find((r) => `${r.country || ''} ${r.admin1 || ''} ${r.country_code || ''}`.toLowerCase().includes(hint))
    : null;
  return match || results[0];
}

function makeDay(code, max, min, rain, source) {
  if (code == null || max == null || min == null) return null;
  return {
    ...describe(code),
    temp: Math.round(max),
    tempMin: Math.round(min),
    tempMax: Math.round(max),
    rain: rain ?? null,
    source,
  };
}

// Returns one weather object per trip day (or null for a day we could not fill)
export async function getWeatherForTrip(destination, startDate, days) {
  const place = await geocode(destination);
  if (!place) return null;

  const dates = Array.from({ length: days }, (_, i) => addDays(startDate, i));
  const lastForecastDay = addDays(todayIso(), 15); // forecasts cover about 16 days
  const forecastDates = dates.filter((d) => d <= lastForecastDay);
  const farDates = dates.filter((d) => d > lastForecastDay);
  const byDate = {};

  // Real forecast for the days that are close enough
  if (forecastDates.length) {
    const data = await getJson(FORECAST_URL, {
      latitude: place.latitude,
      longitude: place.longitude,
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      timezone: 'auto',
      start_date: forecastDates[0],
      end_date: forecastDates[forecastDates.length - 1],
    });
    const d = data.daily || {};
    (d.time || []).forEach((date, i) => {
      byDate[date] = makeDay(
        d.weather_code?.[i], d.temperature_2m_max?.[i], d.temperature_2m_min?.[i],
        d.precipitation_probability_max?.[i], 'forecast'
      );
    });
  }

  // For far-away days, use what the weather actually was on the same dates last year
  if (farDates.length) {
    const lastYearStart = addYears(farDates[0], -1);
    const data = await getJson(ARCHIVE_URL, {
      latitude: place.latitude,
      longitude: place.longitude,
      daily: 'weather_code,temperature_2m_max,temperature_2m_min',
      timezone: 'auto',
      start_date: lastYearStart,
      end_date: addDays(lastYearStart, farDates.length - 1),
    });
    const d = data.daily || {};
    farDates.forEach((date, i) => {
      byDate[date] = makeDay(
        d.weather_code?.[i], d.temperature_2m_max?.[i], d.temperature_2m_min?.[i], null, 'typical'
      );
    });
  }

  return dates.map((date) => byDate[date] || null);
}