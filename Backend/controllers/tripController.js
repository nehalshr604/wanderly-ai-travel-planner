import mongoose from 'mongoose';
import Trip from '../models/Trip.js';

// Shape a database trip the way the frontend expects it
const toClient = (t) => {
  const { _id, __v, user, ...rest } = t;
  return { id: _id, ...rest, savedAt: t.updatedAt };
};

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : null);

// Keep only safe, expected fields of each stay. Links must be http or https.
const cleanStays = (stays) =>
  (Array.isArray(stays) ? stays : [])
    .slice(0, 5)
    .map((s) => ({
      name: str(s?.name, 100),
      area: str(s?.area, 80),
      why: str(s?.why, 200),
      priceText: str(s?.priceText, 60),
      sourceUrl: str(s?.sourceUrl, 500),
      sourceName: str(s?.sourceName, 100),
    }))
    .filter((s) => s.name && s.sourceUrl && /^https?:\/\//i.test(s.sourceUrl));

// Keep only safe, expected fields of the packing list, and limit its size
const cleanPacking = (packing) => {
  if (!packing || !Array.isArray(packing.categories)) return undefined;

  let total = 0;
  const categories = packing.categories.slice(0, 10).map((c) => ({
    name: str(c?.name, 40) || 'Miscellaneous',
    items: (Array.isArray(c?.items) ? c.items : []).slice(0, 60).flatMap((it) => {
      const id = str(it?.id, 40);
      const label = str(it?.label, 60);
      if (!id || !label || total >= 150) return [];
      total += 1;
      const qty = Math.round(Number(it?.qty));
      return [{
        id,
        label,
        qty: Number.isFinite(qty) ? Math.min(99, Math.max(1, qty)) : 1,
        custom: it?.custom === true,
      }];
    }),
  }));

  const ids = new Set(categories.flatMap((c) => c.items.map((it) => it.id)));
  const packed = (Array.isArray(packing.packed) ? packing.packed : [])
    .filter((id) => typeof id === 'string' && ids.has(id)) // only ids that exist
    .slice(0, 150);

  return { categories, packed };
};

// A whole number of travelers between 1 and 12 (anything else becomes 1)
const cleanTravelers = (value) => Math.min(12, Math.max(1, Math.round(Number(value)) || 1));

// Only these fields can be written by the client (nothing else sneaks in)
const pickTripFields = (body) => {
  const allowed = ['destination', 'days', 'budgetPerDay', 'travelers', 'vibes', 'plan', 'stays', 'packing'];
  const data = {};
  allowed.forEach((key) => {
    if (body[key] === undefined) return;
    if (key === 'stays') data.stays = cleanStays(body.stays);
    else if (key === 'travelers') data.travelers = cleanTravelers(body.travelers);
    else if (key === 'packing') {
      const packing = cleanPacking(body.packing);
      if (packing) data.packing = packing;
    } else data[key] = body[key];
  });
  return data;
};

const validationMessage = 'Some trip details are missing or invalid.';

// POST /api/trips
export async function createTrip(req, res, next) {
  try {
    const trip = await Trip.create({ ...pickTripFields(req.body), user: req.user._id });
    res.status(201).json({ trip: toClient(trip.toObject()) });
  } catch (err) {
    if (err.name === 'ValidationError') return res.status(400).json({ message: validationMessage });
    next(err);
  }
}

// GET /api/trips (newest first)
export async function listTrips(req, res, next) {
  try {
    const trips = await Trip.find({ user: req.user._id }).sort({ updatedAt: -1 }).lean();
    res.json({ trips: trips.map(toClient) });
  } catch (err) {
    next(err);
  }
}

// GET /api/trips/:id
export async function getTrip(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Trip not found.' });
    }
    // user: req.user._id means you can only ever read your own trips
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id }).lean();
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    res.json({ trip: toClient(trip) });
  } catch (err) {
    next(err);
  }
}

// PUT /api/trips/:id
export async function updateTrip(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Trip not found.' });
    }
    const trip = await Trip.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      pickTripFields(req.body),
      { new: true, runValidators: true } // new: return the updated document
    ).lean();
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    res.json({ trip: toClient(trip) });
  } catch (err) {
    if (err.name === 'ValidationError') return res.status(400).json({ message: validationMessage });
    next(err);
  }
}

// DELETE /api/trips/:id
export async function deleteTrip(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Trip not found.' });
    }
    const trip = await Trip.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    res.json({ message: 'Trip deleted.' });
  } catch (err) {
    next(err);
  }
}