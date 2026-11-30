import mongoose from 'mongoose';
import JournalEntry from '../models/JournalEntry.js';
import Trip from '../models/Trip.js';
import { todayIso } from '../services/weatherService.js';

const MAX_ENTRIES = 100; // notes per user
const MAX_PHOTOS = 3; // photos per note
const MAX_USER_PHOTOS = 30; // photos per user, in all notes together
const PREVIEW_LENGTH = 160;
const FULL_MAX_CHARS = 560000; // length of the full photo text (about 400 KB of image)
const THUMB_MAX_CHARS = 60000; // length of the thumbnail text
const JPEG_PREFIX = 'data:image/jpeg;base64,';

// One line of text: removes line breaks and control characters
const oneLine = (value, max) =>
  String(value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

// A note is written over many lines, so we keep line breaks but remove other control characters
const multiLine = (value, max) =>
  String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);

const isRealDate = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

// Is this really a JPEG that is not too big? We check the text and the first bytes of the file.
function validImage(value, maxChars) {
  if (typeof value !== 'string' || !value.startsWith(JPEG_PREFIX) || value.length > maxChars) return false;
  const data = value.slice(JPEG_PREFIX.length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return false;
  // Every JPEG file starts with the bytes FF D8 FF
  const start = Buffer.from(data.slice(0, 8), 'base64');
  return start[0] === 0xff && start[1] === 0xd8 && start[2] === 0xff;
}

// The note as the frontend expects it. Full photos are sent only when asked for.
const toClient = (e, { full = false } = {}) => ({
  id: e._id,
  title: e.title,
  body: e.body,
  date: e.date,
  tripId: e.trip || null,
  tripName: e.tripName || null,
  photos: (e.photos || []).map((p) => (full ? { id: p.id, thumb: p.thumb, full: p.full } : { id: p.id, thumb: p.thumb })),
  createdAt: e.createdAt,
  updatedAt: e.updatedAt,
});

// A short version for the list: a preview, the number of photos and the first thumbnail
const toListItem = (e) => {
  const { body, photos, ...rest } = toClient(e);
  return {
    ...rest,
    preview: body.slice(0, PREVIEW_LENGTH),
    photoCount: photos.length,
    cover: photos[0]?.thumb || null,
  };
};

// Checks the title, date and trip. Returns { value } or { error }.
async function readInput(body, userId) {
  const title = oneLine(body.title, 100);
  if (!title) return { error: 'Please give your note a title.' };

  if (!isRealDate(body.date)) return { error: 'Please choose a valid date.' };
  if (body.date > todayIso()) return { error: 'The date cannot be in the future.' };

  let trip = null;
  let tripName = null;
  if (body.tripId) {
    const id = String(body.tripId);
    // Only a trip that belongs to this user can be linked
    const found = mongoose.isValidObjectId(id)
      ? await Trip.findOne({ _id: id, user: userId }).select('destination').lean()
      : null;
    if (!found) return { error: 'The selected trip was not found.' };
    trip = found._id;
    tripName = found.destination;
  }

  return { value: { title, body: multiLine(body.body, 5000), date: body.date, trip, tripName } };
}

// Builds the final list of photos for a note.
// Each item is either { id } (a photo that is already saved) or { full, thumb } (a new photo).
// Photos that are not in the list are removed. If no list is sent, the photos stay as they are.
function buildPhotos(input, existing) {
  if (input === undefined) return { value: existing };
  if (!Array.isArray(input)) return { error: 'The photos are not valid.' };
  if (input.length > MAX_PHOTOS) return { error: `You can add up to ${MAX_PHOTOS} photos to a note.` };

  const saved = new Map(existing.map((p) => [p.id, p]));
  const used = new Set();
  const result = [];

  for (const item of input) {
    if (item?.id) {
      const id = String(item.id);
      const kept = saved.get(id);
      if (!kept || used.has(id)) return { error: 'One of the photos was not found.' };
      used.add(id);
      result.push(kept);
    } else {
      if (!validImage(item?.full, FULL_MAX_CHARS) || !validImage(item?.thumb, THUMB_MAX_CHARS)) {
        return { error: 'One of the photos could not be accepted. Please choose a different photo.' };
      }
      result.push({ id: new mongoose.Types.ObjectId().toString(), thumb: item.thumb, full: item.full });
    }
  }
  return { value: result };
}

// How many photos the user has in all their other notes
async function photosInOtherNotes(userId, excludeId) {
  const match = { user: userId };
  if (excludeId) match._id = { $ne: new mongoose.Types.ObjectId(excludeId) };
  const [row] = await JournalEntry.aggregate([
    { $match: match },
    { $group: { _id: null, total: { $sum: { $size: { $ifNull: ['$photos', []] } } } } },
  ]);
  return row?.total || 0;
}

const photoLimitMessage = `You can keep up to ${MAX_USER_PHOTOS} photos in your journal. Please remove an old photo first.`;

// GET /api/journal (newest memory first). Full photos are not loaded here.
export async function listEntries(req, res, next) {
  try {
    const entries = await JournalEntry.find({ user: req.user._id })
      .select('-photos.full')
      .sort({ date: -1, createdAt: -1 })
      .lean();
    res.json({ entries: entries.map(toListItem) });
  } catch (err) {
    next(err);
  }
}

// GET /api/journal/:id (with the full photos)
export async function getEntry(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Note not found.' });
    }
    const entry = await JournalEntry.findOne({ _id: req.params.id, user: req.user._id }).lean();
    if (!entry) return res.status(404).json({ message: 'Note not found.' });
    res.json({ entry: toClient(entry, { full: true }) });
  } catch (err) {
    next(err);
  }
}

// POST /api/journal
export async function createEntry(req, res, next) {
  try {
    const count = await JournalEntry.countDocuments({ user: req.user._id });
    if (count >= MAX_ENTRIES) {
      return res.status(400).json({
        message: `You have reached the limit of ${MAX_ENTRIES} notes. Please delete an old note first.`,
      });
    }

    const checked = await readInput(req.body || {}, req.user._id);
    if (checked.error) return res.status(400).json({ message: checked.error });

    const built = buildPhotos(req.body?.photos, []);
    if (built.error) return res.status(400).json({ message: built.error });

    const others = await photosInOtherNotes(req.user._id, null);
    if (others + built.value.length > MAX_USER_PHOTOS) {
      return res.status(400).json({ message: photoLimitMessage });
    }

    const entry = await JournalEntry.create({ ...checked.value, photos: built.value, user: req.user._id });
    res.status(201).json({ entry: toClient(entry.toObject()) });
  } catch (err) {
    next(err);
  }
}

// PUT /api/journal/:id
export async function updateEntry(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Note not found.' });
    }

    const checked = await readInput(req.body || {}, req.user._id);
    if (checked.error) return res.status(400).json({ message: checked.error });

    const existing = await JournalEntry.findOne({ _id: req.params.id, user: req.user._id })
      .select('photos')
      .lean();
    if (!existing) return res.status(404).json({ message: 'Note not found.' });

    const built = buildPhotos(req.body?.photos, existing.photos || []);
    if (built.error) return res.status(400).json({ message: built.error });

    const others = await photosInOtherNotes(req.user._id, req.params.id);
    if (others + built.value.length > MAX_USER_PHOTOS) {
      return res.status(400).json({ message: photoLimitMessage });
    }

    const entry = await JournalEntry.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { ...checked.value, photos: built.value },
      { new: true, runValidators: true }
    ).lean();
    if (!entry) return res.status(404).json({ message: 'Note not found.' });
    res.json({ entry: toClient(entry) });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/journal/:id
export async function deleteEntry(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Note not found.' });
    }
    const entry = await JournalEntry.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!entry) return res.status(404).json({ message: 'Note not found.' });
    res.json({ message: 'Note deleted.' });
  } catch (err) {
    next(err);
  }
}