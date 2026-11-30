
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import connectDB from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import tripRoutes from './routes/tripRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import journalRoutes from './routes/journalRoutes.js';

// Load values from the .env file into process.env (must run first)
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// ---------- Middleware ----------
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));

// ---------- Routes ----------
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Wanderly API is running',
    time: new Date().toISOString(),
  });
});

// The journal accepts photos, so it is allowed a bigger request. It must come before the small parser.
app.use('/api/journal', express.json({ limit: '3mb' }), journalRoutes);

// Everything below this line only accepts small requests
app.use(express.json({ limit: '200kb' }));
app.use('/api/auth', authRoutes);
app.use('/api/trips', tripRoutes);
app.use('/api/ai', aiRoutes);

// Any URL that is not defined above (must stay below all routes)
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Error handler: if something breaks, the server should not crash
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'That upload is too large. Please use fewer or smaller photos.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'The request could not be read.' });
  }
  console.error(err);
  res.status(500).json({ message: 'Something went wrong on the server.' });
});

// ---------- Start ----------
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Wanderly API running on http://localhost:${PORT}`);
  });
});