import { Router } from 'express';
import { askAI } from '../services/aiService.js';
import {
  validateInput,
  validateRegenInput,
  generateItinerary,
  regenerateDay,
} from '../services/itineraryService.js';
import { getWeatherForTrip, parseStartDate, addDays } from '../services/weatherService.js';
import { findStays } from '../services/staysService.js';
import { validatePackingInput, generatePacking } from '../services/packingService.js';
import { makeKey, getCached, setCached, useQuota, refundQuota, limitMessage, norm, DAY } from '../services/aiGuard.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect); // only logged-in users can use the AI (it uses our quota)

const NO_WEATHER = { icon: 'cloud_off', label: 'Unavailable', temp: null, source: 'none' };

// A copy, so we never change the object that is saved in the cache
const copy = (value) => JSON.parse(JSON.stringify(value));

// Runs an AI job after taking one try from the user's daily allowance.
// If the job fails, the try is given back. Returns { value } or { limited: message }.
async function withQuota(userId, field, work) {
  const quota = await useQuota(userId, field);
  if (!quota.ok) return { limited: limitMessage(field, quota.limit) };
  try {
    return { value: await work() };
  } catch (err) {
    await refundQuota(userId, field);
    throw err;
  }
}

// GET /api/ai/ping : confirms the key and model work
router.get('/ping', async (req, res) => {
  try {
    const text = await askAI(
      'Reply with exactly this JSON and nothing else: {"ok": true, "message": "Wanderly AI is connected"}',
      { json: true, temperature: 0 }
    );
    res.json({ reply: JSON.parse(text) });
  } catch (err) {
    res.status(502).json({ message: err.message });
  }
});

// POST /api/ai/itinerary : builds a new itinerary with real weather
router.post('/itinerary', async (req, res) => {
  const checked = validateInput(req.body || {});
  if (checked.error) return res.status(400).json({ message: checked.error });

  const start = parseStartDate(req.body?.startDate);
  if (start.error) return res.status(400).json({ message: start.error });

  const input = checked.value;

  try {
    // The same destination, days, budget (rounded) and vibes give the same saved answer
    const key = makeKey('itinerary', {
      d: norm(input.destination),
      days: input.days,
            b: Math.round(input.budgetPerDay / 500),
      t: input.travelers,
      v: input.vibes.map(norm).sort(),
    });

    let base = await getCached('itinerary', key, 14 * DAY);
    if (!base) {
      const result = await withQuota(req.user._id, 'itinerary', () => generateItinerary(input));
      if (result.limited) return res.status(429).json({ message: result.limited });
      base = result.value;
      await setCached('itinerary', key, base);
    }

    // The saved plan is shared, but the details of this request are always the user's own
    const trip = copy(base);
    trip.destination = input.destination;
    trip.days = input.days;
    trip.budgetPerDay = input.budgetPerDay;
    trip.vibes = input.vibes; 
    trip.travelers = input.travelers;

    // Weather is always fresh and never saved in the cache. If it fails, the itinerary is still returned.
    let weather = null;
    try {
      weather = await getWeatherForTrip(trip.destination, start.value, trip.days);
    } catch (err) {
      console.error('Weather lookup failed:', err.message);
    }

    trip.plan = trip.plan.map((day, i) => ({
      ...day,
      date: addDays(start.value, i),
      weather: weather?.[i] || NO_WEATHER,
    }));

    res.json({ trip });
  } catch (err) {
    res.status(502).json({ message: err.message });
  }
});

// POST /api/ai/regenerate-day : rewrites one day of a trip (never cached, because it is personal)
router.post('/regenerate-day', async (req, res) => {
  const checked = validateRegenInput(req.body || {});
  if (checked.error) return res.status(400).json({ message: checked.error });

  try {
    const result = await withQuota(req.user._id, 'regenerate', () => regenerateDay(checked.value));
    if (result.limited) return res.status(429).json({ message: result.limited });
    res.json({ day: result.value });
  } catch (err) {
    res.status(502).json({ message: err.message });
  }
});

// POST /api/ai/stays : real stay options found on the web (not live prices)
router.post('/stays', async (req, res) => {
  // Reuse the same destination and budget checks (days and vibes are not needed here)
  const checked = validateInput({ ...(req.body || {}), days: 1, vibes: [] });
  if (checked.error) return res.status(400).json({ message: checked.error });

  try {
    const key = makeKey('stays', { d: norm(checked.value.destination) });

    // Stay results come from the web, so a saved answer is only used for 7 days
    let stays = await getCached('stays', key, 7 * DAY);
    if (!stays) {
      const result = await withQuota(req.user._id, 'stays', () => findStays(checked.value));
      if (result.limited) return res.status(429).json({ message: result.limited });
      stays = result.value;
      if (stays.length > 0) await setCached('stays', key, stays); // an empty result may be a one-time problem
    }
    res.json({ stays: copy(stays) });
  } catch (err) {
    res.status(502).json({ message: err.message });
  }
});

// POST /api/ai/packing : a packing list based on the trip and its weather
router.post('/packing', async (req, res) => {
  const checked = validatePackingInput(req.body || {});
  if (checked.error) return res.status(400).json({ message: checked.error });

  const { destination, days, vibes, weather } = checked.value;

  try {
    // The weather is turned into a rough band, so similar weather gives the same saved list
    const mins = weather.map((w) => w.tempMin).filter((n) => n != null);
    const maxs = weather.map((w) => w.tempMax).filter((n) => n != null);
    const rains = weather.map((w) => w.rain).filter((n) => n != null);
    const climate = mins.length && maxs.length
      ? { lo: Math.round(Math.min(...mins) / 5), hi: Math.round(Math.max(...maxs) / 5), wet: rains.length ? Math.max(...rains) >= 40 : false }
      : 'unknown';
    const key = makeKey('packing', { d: norm(destination), days, v: vibes.map(norm).sort(), climate });

    let packing = await getCached('packing', key, 14 * DAY);
    if (!packing) {
      const result = await withQuota(req.user._id, 'packing', () => generatePacking(checked.value));
      if (result.limited) return res.status(429).json({ message: result.limited });
      packing = result.value;
      await setCached('packing', key, packing);
    }
    res.json({ packing: copy(packing) });
  } catch (err) {
    res.status(502).json({ message: err.message });
  }
});

export default router;