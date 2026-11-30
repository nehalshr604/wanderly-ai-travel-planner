import mongoose from 'mongoose';

// A saved AI answer, so the same request does not call the AI again
const cacheSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  kind: { type: String, required: true }, // itinerary, stays or packing
  value: { type: mongoose.Schema.Types.Mixed, required: true },
  createdAt: { type: Date, default: Date.now },
});

// MongoDB deletes a saved answer by itself after 14 days
cacheSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 14 });

export default mongoose.model('AiCache', cacheSchema);