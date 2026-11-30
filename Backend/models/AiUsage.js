import mongoose from 'mongoose';

// How many AI requests one user has made on one day
const usageSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  day: { type: String, required: true }, // YYYY-MM-DD in Indian time
  itinerary: { type: Number, default: 0 },
  regenerate: { type: Number, default: 0 },
  stays: { type: Number, default: 0 },
  packing: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

// One row per user per day. This also lets us count safely when many requests arrive together.
usageSchema.index({ user: 1, day: 1 }, { unique: true });
// Old rows are deleted by MongoDB after 3 days
usageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 3 });

export default mongoose.model('AiUsage', usageSchema);