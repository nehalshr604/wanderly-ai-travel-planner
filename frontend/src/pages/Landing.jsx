  import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { isLoggedIn } from '../utils/api';
import Reveal from '../components/Reveal';

// Comfort level sets the daily budget that the Planner starts with
const COMFORT = [
  { name: 'Budget', perDay: 2500 },
  { name: 'Boutique', perDay: 5000 },
  { name: 'Luxury', perDay: 10000 },
];

// The placeholder in the destination box changes by itself
const PLACEHOLDERS = ['Kyoto, Japan', 'Jaipur, India', 'Lisbon, Portugal', 'Banff, Canada'];

// Sample journeys. Tapping one opens the Planner with it filled in.
const JOURNEYS = [
  {
    destination: 'Kyoto, Japan',
    days: 7,
    perDay: 5000,
    region: 'KYOTO & UJI · Ryokan & Tea Culture',
    title: '7 Days of Hidden Ryokans in Kyoto',
    text: 'Wander tranquil temple corridors, sleep upon fragrant tatami mats, and partake in private sunrise rituals.',
    pace: 'Unhurried & Reflective',
    badge: 'Heritage Pick',
    image: 'https://images.unsplash.com/photo-1545569341-9eb8b30979d9?w=600',
  },
  {
    destination: 'Amalfi, Italy',
    days: 5,
    perDay: 7000,
    region: 'SOUTHERN ITALY · Clifftop Hideaways',
    title: 'Coastal Reverie: The Slow Amalfi Circuit',
    text: 'Skip congested highway coaches for coastal mule paths and secluded cliffside lemon orchards.',
    pace: 'Breezy & Coastal',
    badge: 'Gastronomy',
    image: 'https://images.unsplash.com/photo-1533104816931-20fa691ff6ca?w=600',
  },
  {
    destination: 'Oaxaca, Mexico',
    days: 6,
    perDay: 4000,
    region: 'OAXACA VALLEY · Mezcal & Weaving',
    title: 'Earth, Smoke & Loom',
    text: 'Traditional mezcal palenques, Zapotec loom weavers, and candlelit night markets.',
    pace: 'Earthy & Immersive',
    badge: 'Craft & Culture',
    image: 'https://images.unsplash.com/photo-1512813195386-6cf811ad3542?w=600',
  },
];

const FEATURES = [
  { icon: 'partly_cloudy_day', label: 'Real weather forecasts' },
  { icon: 'hotel', label: 'Stays found on the web' },
  { icon: 'edit_note', label: 'A journal for your trips' },
  { icon: 'picture_as_pdf', label: 'Download as PDF' },
];

export default function Landing() {
  const navigate = useNavigate();
  const loggedIn = isLoggedIn();

  const [destination, setDestination] = useState('');
  const [days, setDays] = useState(7);
  const [comfort, setComfort] = useState('Boutique');
  const [error, setError] = useState('');
  const [hint, setHint] = useState(0);

  // Change the placeholder every few seconds
  useEffect(() => {
    const timer = setInterval(() => setHint((i) => (i + 1) % PLACEHOLDERS.length), 2800);
    return () => clearInterval(timer);
  }, []);

  // Fills the Planner's saved draft, then opens the Planner.
  // If the user is not logged in, login comes first and then brings them back to the Planner.
  const openPlanner = ({ destination: place, days: dayCount, perDay }) => {
    let draft = {};
    try {
      draft = JSON.parse(localStorage.getItem('wanderly_draft')) || {};
    } catch {
      // a broken draft is ignored
    }
    localStorage.setItem(
      'wanderly_draft',
      JSON.stringify({ ...draft, destination: place, days: dayCount, budgetPerDay: perDay })
    );
    navigate('/planner');
  };

  const startPlanning = (e) => {
    e.preventDefault();
    if (!destination.trim()) {
      setError('Please enter a destination.');
      return;
    }
    setError('');
    const level = COMFORT.find((c) => c.name === comfort);
    openPlanner({ destination: destination.trim(), days, perDay: level.perDay });
  };

  return (
    <div className="min-h-screen bg-background pb-10">
      {/* Header */}
      <header className="flex items-center justify-between px-5 py-4 sticky top-0 bg-background/95 backdrop-blur-sm z-30 border-b border-outline-variant/30">
        <span className="material-symbols-outlined text-primary" aria-hidden="true">menu_book</span>
        <h1 className="font-serif italic text-2xl text-primary">Wanderly</h1>
        <button
          onClick={() => navigate(loggedIn ? '/dashboard' : '/login')}
          className="press text-sm font-semibold text-primary border border-primary/40 rounded-full px-4 py-1.5 hover:bg-primary/5"
        >
          {loggedIn ? 'My trips' : 'Log in'}
        </button>
      </header>

      {/* Edition tag */}
      <div className="px-5 mt-4 fade-up" style={{ '--i': 0 }}>
        <span className="inline-block bg-surface-container-high text-primary text-xs font-bold tracking-widest uppercase px-3 py-1 rounded-full">
          Edition No. 24 • Autumn Curation
        </span>
      </div>

      {/* Hero Headline */}
      <div className="px-5 mt-4 fade-up" style={{ '--i': 1 }}>
        <h2 className="font-serif text-4xl font-semibold text-on-surface leading-tight">
          Curate journeys that <span className="italic text-primary">linger in memory.</span>
        </h2>
        <p className="text-on-surface-variant mt-3 text-base">
          AI-crafted bespoke itineraries matching your travel rhythm and soul. Grounded in real weather and real places.
        </p>
      </div>

      {/* Trip Input Card */}
      <form
        onSubmit={startPlanning}
        className="mx-5 mt-6 bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-5 shadow-sm fade-up"
        style={{ '--i': 2 }}
      >
        <div className="flex justify-between items-center mb-4">
          <span className="text-xs font-bold uppercase text-primary tracking-wide">Expedition Draft</span>
          <span className="text-xs text-secondary font-semibold">● AI-assisted</span>
        </div>

        <label htmlFor="destination" className="text-xs font-bold uppercase text-on-surface-variant">Destination</label>
        <input
          id="destination"
          type="text"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          maxLength={80}
          placeholder={PLACEHOLDERS[hint]}
          className="w-full mt-1 mb-1 px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-on-surface outline-none focus:border-primary transition-colors"
        />
        <p key={error} className={`text-xs font-semibold text-red-700 min-h-[1rem] mb-3 ${error ? 'shake' : ''}`}>{error}</p>

        <label className="text-xs font-bold uppercase text-on-surface-variant">Duration</label>
        <div className="flex items-center justify-between mt-1 mb-1 bg-surface-container-low rounded-lg px-3 py-2">
          <button
            type="button"
            onClick={() => setDays(Math.max(1, days - 1))}
            disabled={days <= 1}
            aria-label="One day less"
            className="press text-primary text-xl font-bold w-8 h-8 flex items-center justify-center disabled:opacity-30"
          >
            -
          </button>
          <span className="font-semibold text-on-surface">
            {days} <span className="text-xs font-normal text-on-surface-variant">{days === 1 ? 'Day' : 'Days'}</span>
          </span>
          <button
            type="button"
            onClick={() => setDays(Math.min(14, days + 1))}
            disabled={days >= 14}
            aria-label="One day more"
            className="press text-primary text-xl font-bold w-8 h-8 flex items-center justify-center disabled:opacity-30"
          >
            +
          </button>
        </div>
        <p className="text-[11px] text-on-surface-variant text-center mb-4">Choose between 1 and 14 days</p>

        <label className="text-xs font-bold uppercase text-on-surface-variant">Comfort Level</label>
        <div className="flex gap-2 mt-2 mb-1">
          {COMFORT.map((level) => (
            <button
              type="button"
              key={level.name}
              onClick={() => setComfort(level.name)}
              className={`press flex-1 py-2 rounded-lg text-sm font-semibold border transition-colors ${
                comfort === level.name
                  ? 'border-primary text-primary bg-surface-container'
                  : 'border-outline-variant text-on-surface-variant'
              }`}
            >
              {level.name}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-on-surface-variant mb-5">
          Starts the planner at ₹{COMFORT.find((c) => c.name === comfort).perDay.toLocaleString('en-IN')} per day. You can change it there.
        </p>

        <button
          type="submit"
          className="press sheen w-full bg-primary text-white py-3 rounded-lg font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
        >
          Plan My Journey
          <span className="material-symbols-outlined text-lg">arrow_forward</span>
        </button>
      </form>

      {/* A sample trip, so visitors can see the result without an account */}
      <button
        onClick={() => navigate('/sample')}
        className="press fade-up mx-5 mt-4 w-[calc(100%-2.5rem)] flex items-center justify-center gap-2 py-3 rounded-xl border border-primary/40 text-primary font-semibold bg-white/70 hover:bg-primary/5"
        style={{ '--i': 3 }}
      >
        <span className="material-symbols-outlined text-lg">visibility</span>
        See a sample trip (no account needed)
      </button>

      {/* What Wanderly gives you (real features only) */}
      <Reveal className="mx-5 mt-5 bg-surface-container-low rounded-lg px-4 py-3">
        <p className="text-[11px] font-bold uppercase tracking-wide text-primary mb-2">Built on real data</p>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {FEATURES.map((f, i) => (
            <span key={f.label} className="pop-in flex items-center gap-1 text-xs text-on-surface-variant" style={{ '--i': i + 4 }}>
              <span className="material-symbols-outlined text-primary text-base">{f.icon}</span>
              {f.label}
            </span>
          ))}
        </div>
      </Reveal>

      {/* Sample journeys */}
      <div className="px-5 mt-8">
        <Reveal className="mb-3">
          <span className="text-xs font-bold uppercase text-primary tracking-wide">Inspiration</span>
          <h3 className="font-serif text-2xl text-on-surface mt-1">Journeys of Note</h3>
          <p className="text-xs text-on-surface-variant mt-1">Tap a journey to open the planner with it ready.</p>
        </Reveal>

        {JOURNEYS.map((j, i) => (
          <Reveal key={j.title} className="mb-5" delay={i * 90}>
            <button
              onClick={() => openPlanner(j)}
              className="group lift press block w-full text-left rounded-xl overflow-hidden border border-outline-variant/40 shadow-sm"
            >
              <div className="h-44 relative overflow-hidden">
                <div
                  className="absolute inset-0 bg-cover bg-center transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none"
                  style={{ backgroundImage: `url('${j.image}')` }}
                ></div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent"></div>
                <span className="absolute top-3 left-3 bg-surface-container-lowest/95 text-xs font-semibold px-2 py-1 rounded-full flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm">calendar_today</span> {j.days} Days
                </span>
                <span className="absolute top-3 right-3 bg-primary/95 text-white text-xs font-semibold px-2 py-1 rounded-full">
                  {j.badge}
                </span>
              </div>
              <div className="p-4 bg-surface-container-lowest">
                <p className="text-xs text-on-surface-variant mb-1">{j.region}</p>
                <h4 className="font-serif text-lg text-on-surface font-semibold">{j.title}</h4>
                <p className="text-sm text-on-surface-variant mt-1">{j.text}</p>
                <div className="flex justify-between items-center mt-3 text-xs">
                  <span className="text-on-surface-variant">EST. PACE: {j.pace}</span>
                  <span className="text-primary font-semibold whitespace-nowrap transition-transform duration-300 group-hover:translate-x-1 motion-reduce:transition-none">
                    Plan this trip →
                  </span>
                </div>
              </div>
            </button>
          </Reveal>
        ))}
      </div>

      {/* Quote Section */}
      <Reveal className="px-8 py-6 text-center">
        <p className="font-serif italic text-lg text-on-surface">
          "We travel not to escape life, but for life not to escape us."
        </p>
        <p className="text-xs text-on-surface-variant mt-2 uppercase tracking-wide">— Anonymous</p>
      </Reveal>

      <p className="px-8 pb-4 text-center text-[11px] text-on-surface-variant">
        Wanderly is a student project. Suggestions are for planning only. Please verify prices and availability before booking.
      </p>
    </div>
  );
}

