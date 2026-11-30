import mongoose from 'mongoose';

// One photo of a note: a small thumbnail and the resized full photo
const photoSchema = new mongoose.Schema(
  {
    id: String,
    thumb: String, // data URL of a small JPEG
    full: String, // data URL of the resized JPEG
  },
  { _id: false }
);

const journalSchema = new mongoose.Schema(
  {
    // Who owns this note
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    body: { type: String, default: '', maxlength: 5000 },
    date: { type: String, required: true }, // YYYY-MM-DD, the day of the memory
    // Optional link to one of the user's saved trips
    trip: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', default: null },
    // A copy of the trip name, so the note still shows it if the trip is deleted later
    tripName: { type: String, default: null },
    photos: { type: [photoSchema], default: [] },
  },
  { timestamps: true }
);

// Makes "all notes of this user, newest first" fast
journalSchema.index({ user: 1, date: -1 });

export default mongoose.model('JournalEntry', journalSchema);