import mongoose from 'mongoose';

// One activity card inside a day
const itemSchema = new mongoose.Schema(
  {
    id: String, // used as the React key on the frontend
    time: String,
    category: { type: String, enum: ['Activities', 'Food', 'Transport'] },
    title: String,
    desc: String,
    cost: Number,
  },
  { _id: false }
);

// Weather for one day
const weatherSchema = new mongoose.Schema(
  {
    icon: String,
    label: String,
    temp: Number, // daytime temperature in °C
    tempMin: Number,
    tempMax: Number,
    rain: Number, // chance of rain in percent (forecast only)
    source: String, // 'forecast', 'typical' or 'none'
  },
  { _id: false }
);

// One full day of the itinerary
const daySchema = new mongoose.Schema(
  {
    day: Number,
    date: String, // YYYY-MM-DD
    title: String,
    stay: Number,
    revised: String,
    weather: weatherSchema,
    items: [itemSchema],
  },
  { _id: false }
);

// One place to stay, found on the web
const staySchema = new mongoose.Schema(
  {
    name: String,
    area: String,
    why: String,
    priceText: String, // copied from the source page, never estimated
    sourceUrl: String,
    sourceName: String,
  },
  { _id: false }
);

// The packing checklist: items grouped in categories, plus the ids of packed items
const packItemSchema = new mongoose.Schema(
  { id: String, label: String, qty: Number, custom: Boolean },
  { _id: false }
);
const packCategorySchema = new mongoose.Schema(
  { name: String, items: [packItemSchema] },
  { _id: false }
);
const packingSchema = new mongoose.Schema(
  { categories: [packCategorySchema], packed: [String] },
  { _id: false }
);

const tripSchema = new mongoose.Schema(
  {
    // Which user owns this trip (linked to the User model)
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    destination: { type: String, required: true, trim: true },
    days: { type: Number, required: true, min: 1 },
    budgetPerDay: { type: Number, required: true },
    travelers: { type: Number, default: 1, min: 1, max: 12 },
    vibes: [String],
    plan: [daySchema],
    // default: undefined keeps "never created" different from "created but empty"
    stays: { type: [staySchema], default: undefined },
    packing: { type: packingSchema, default: undefined },
  },
  { timestamps: true }
);

export default mongoose.model('Trip', tripSchema);