import crypto from 'crypto';
import AiCache from '../models/AiCache.js';
import AiUsage from '../models/AiUsage.js';
import { todayIso } from './weatherService.js';

// How many AI requests one user may make per day. Change a number here to change a limit.
const DEFAULT_LIMITS = { itinerary: 4, regenerate: 8, stays: 4, packing: 4 };

const LABELS = {
  itinerary: 'new itineraries',
  regenerate: 'day rewrites',
  stays: 'stay searches',
  packing: 'packing lists',
};

export const DAY = 24 * 60 * 60 * 1000;

// Text made lowercase with single spaces, so "Jaipur,  India" and "jaipur, india" are the same
export const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

// While developing, set AI_CACHE=off or AI_LIMITS=off in .env to switch these off
const cacheOn = () => process.env.AI_CACHE !== 'off';
const limitsOn = () => process.env.AI_LIMITS !== 'off';

// A limit can also be set in .env for testing, for example AI_LIMIT_ITINERARY=1
const limitFor = (field) => Number(process.env[`AI_LIMIT_${field.toUpperCase()}`]) || DEFAULT_LIMITS[field];

// ---------- Cache ----------
export function makeKey(kind, parts) {
  return `${kind}:${crypto.createHash('sha1').update(JSON.stringify(parts)).digest('hex')}`;
}

export async function getCached(kind, key, maxAgeMs) {
  if (!cacheOn()) return null;
  try {
    const doc = await AiCache.findOne({ key }).lean();
    if (!doc || Date.now() - new Date(doc.createdAt).getTime() > maxAgeMs) return null;
    console.log(`AI cache hit: ${kind}`);
    return doc.value;
  } catch (err) {
    console.error('Cache read failed:', err.message); // the cache is optional, so we carry on without it
    return null;
  }
}

export async function setCached(kind, key, value) {
  if (!cacheOn()) return;
  try {
    await AiCache.findOneAndUpdate({ key }, { $set: { kind, value, createdAt: new Date() } }, { upsert: true });
  } catch (err) {
    console.error('Cache write failed:', err.message);
  }
}

// ---------- Daily limits ----------
// Takes one try from the user's allowance for today.
// The update only matches while the count is below the limit. If it does not match, the insert of
// "this user, this day" fails with a duplicate key error (code 11000), which means the limit is reached.
export async function useQuota(userId, field) {
  if (!limitsOn()) return { ok: true };
  const limit = limitFor(field);
  try {
    await AiUsage.findOneAndUpdate(
      { user: userId, day: todayIso(), [field]: { $lt: limit } },
      { $inc: { [field]: 1 } },
      { upsert: true }
    );
    return { ok: true };
  } catch (err) {
    if (err.code === 11000) return { ok: false, limit };
    throw err;
  }
}

// Gives the try back, for example when the AI failed and the user got nothing
export async function refundQuota(userId, field) {
  if (!limitsOn()) return;
  try {
    await AiUsage.updateOne({ user: userId, day: todayIso(), [field]: { $gt: 0 } }, { $inc: { [field]: -1 } });
  } catch (err) {
    console.error('Refund failed:', err.message);
  }
}

export const limitMessage = (field, limit) =>
  `You have used your ${limit} ${LABELS[field]} for today. The limit resets tomorrow. Meanwhile, you can open the sample trip from the home page.`;