# Wanderly – AI Travel Planner

Wanderly is a full-stack, planning-only travel web application. Enter a destination, dates, group size, vibes and a daily budget, and Wanderly creates a day-by-day itinerary with a real weather forecast, verified stay suggestions, a packing checklist, a budget chart and a downloadable PDF. It does **not** take payments or make bookings.

**Live demo:** [add Vercel link after deployment]
**Demo account:** [add demo email and password after deployment]

> The backend runs on a free tier and may take 30–60 seconds to wake up on the first request.


## Features

- Email-password and Google sign-in, with email format and domain (MX) check
- AI itinerary generation and single-day regeneration
- Real weather forecast per day (typical weather beyond 16 days, clearly labelled)
- Stay suggestions found from web sources and verified in code (no invented names or prices)
- AI packing checklist based on weather and trip type
- Budget breakdown chart and PDF export
- Travel journal with notes and compressed photos
- Settings: name, password, theme (light/dark/system), avatars, delete account
- "Who's Coming?" group size that adapts the plan and budget
- Public sample trip page that works without login

## Tech Stack

| Area | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, React Router, Recharts, jsPDF |
| Backend | Node.js, Express |
| Database | MongoDB Atlas, Mongoose |
| Auth | JWT, bcryptjs, Google Identity Services |
| AI | Google Gemini (with fallback model), Groq backup |
| Weather | Open-Meteo |
| Search | Tavily |
| Hosting | Vercel (frontend), Render (backend) |

## Reliability and Security

- Provider chain with retry and fallback for AI failures
- AI responses cached in MongoDB (14-day TTL) and per-user daily limits
- Passwords hashed with bcrypt; tokens invalidated after password change
- Ownership checks on all user data; secrets only in environment variables

## Run Locally

Requirements: Node.js 18+, a MongoDB Atlas connection string, and API keys for the services above.

```bash
# Backend
cd Backend
npm install
cp .env.example .env     # then fill in your own values
npm run dev

# Frontend (new terminal)
cd frontend
npm install
cp .env.example .env     # then fill in your own values
npm run dev
```

Frontend runs on http://localhost:5173 and backend on http://localhost:5000.

## Limitations

- No live hotel prices or availability (this needs paid partner APIs)
- AI costs and timings are estimates
- Password reset, email verification, maps and trip sharing are planned future work

## Author

NEHAL SHARMA – Final-year BCA (AI & Data Science), JECRC University, Jaipur
Major Project, 2026

## License

All Rights Reserved. The code is public for viewing and evaluation only. See the [LICENSE](LICENSE) file.