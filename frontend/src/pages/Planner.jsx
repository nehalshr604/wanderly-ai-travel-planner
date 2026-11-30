import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import CountUp from '../components/CountUp';
import Reveal from '../components/Reveal';
import Crowd from '../components/Crowd';

const VIBES = [
  { name: 'Adventure', icon: 'hiking' },
  { name: 'Cultural Immersion', icon: 'account_balance' },
  { name: 'Slow Food & Wine', icon: 'wine_bar' },
  { name: 'Artisan Craft', icon: 'handyman' },
  { name: 'Hidden Gems', icon: 'explore' },
  { name: 'Architecture', icon: 'apartment' },
];

const SUGGESTIONS = [
  { label: 'Kyoto, Japan', icon: 'temple_buddhist' },
  { label: 'Florence, Italy', icon: 'palette' },
  { label: 'Oaxaca, Mexico', icon: 'local_florist' },
];

// What the "?" button explains
const HOW_IT_WORKS = [
  { icon: 'edit_note', title: 'Tell us your plan', text: 'Choose a destination, dates, daily budget, how many people are going, and a few vibes.' },
  { icon: 'auto_awesome', title: 'AI drafts your days', text: 'You get a day-by-day plan. Costs are estimates for the whole group, not live prices.' },
  { icon: 'partly_cloudy_day', title: 'Real weather', text: 'A real forecast for about the next 16 days. Later dates show the weather from the same dates last year.' },
  { icon: 'hotel', title: 'Stays from the web', text: 'We search the web for real places to stay. You check the price and book on your own.' },
];

const MAX_TRAVELERS = 12;
const clampTravelers = (n) => Math.min(MAX_TRAVELERS, Math.max(1, Math.round(Number(n)) || 1));

// A name and a short line for each group size
function groupInfo(n) {
  if (n === 1) return { name: 'Solo', text: 'Just you. Wander at your own pace.' };
  if (n === 2) return { name: 'Duo', text: 'A trip for two. Cozy and easy to plan.' };
  if (n <= 5) return { name: 'Friends trip', text: 'Room for fun. The costs are shared by the group.' };
  if (n <= 9) return { name: 'Big group', text: 'We will keep the stops easy to reach together.' };
  return { name: 'Whole crew', text: 'A big crowd! We will avoid places that need many bookings.' };
}

// ---------- Date helpers (dates are YYYY-MM-DD strings) ----------
const todayStr = () => new Date().toLocaleDateString('en-CA');
const addDaysStr = (iso, n) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA');
};
const prettyDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

const makeDefaults = () => ({
  destination: '',
  days: 7,
  budgetPerDay: 5000, // for one person
  travelers: 1,
  vibes: [],
  startDate: addDaysStr(todayStr(), 1), // tomorrow
});

const formatINR = (n) => '₹' + n.toLocaleString('en-IN');

export default function Planner() {
  const navigate = useNavigate();

  // Start from the saved draft if there is one, otherwise from the defaults
  const [form, setForm] = useState(() => {
    const base = makeDefaults();
    try {
      const saved = JSON.parse(localStorage.getItem('wanderly_draft'));
      if (!saved) return base;
      const merged = { ...base, ...saved };
      // A draft saved earlier may hold a date that has already passed
      if (!merged.startDate || merged.startDate < todayStr()) merged.startDate = base.startDate;
      merged.travelers = clampTravelers(merged.travelers); // older drafts have no group size
      return merged;
    } catch {
      return base;
    }
  });
  const [error, setError] = useState('');
  const [draftSaved, setDraftSaved] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const { destination, days, budgetPerDay, travelers, vibes, startDate } = form;
  const today = todayStr();

  // The Escape key closes the help sheet
  useEffect(() => {
    if (!helpOpen) return;
    const onKey = (e) => e.key === 'Escape' && setHelpOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [helpOpen]);

  // These values are not stored in state. They are worked out from the form on every render.
  const total = days * budgetPerDay * travelers; // for the whole group
  const stay = Math.round(budgetPerDay * 0.56);
  const dining = Math.round(budgetPerDay * 0.28);
  const leisure = budgetPerDay - stay - dining;
  const endDate = addDaysStr(startDate, days - 1);
  const group = groupInfo(travelers);

  // How many trip days fall inside the 16-day forecast window
  const offset = Math.round((new Date(`${startDate}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000);
  const forecastDays = Math.max(0, Math.min(days, 16 - offset));
  const weatherNote =
    forecastDays === days
      ? 'Real weather forecast will be shown for every day.'
      : forecastDays === 0
      ? 'This date is more than 16 days away, so typical weather from the same dates last year will be shown.'
      : `Real forecast for the first ${forecastDays} ${forecastDays === 1 ? 'day' : 'days'}, typical weather from last year for the rest.`;

  const update = (key, value) => setForm({ ...form, [key]: value });
  const setTravelers = (n) => update('travelers', clampTravelers(n));

  // Vibe chip: remove it if selected, add it if not
  const toggleVibe = (name) => {
    const next = vibes.includes(name) ? vibes.filter((v) => v !== name) : [...vibes, name];
    update('vibes', next);
  };

  const saveDraft = () => {
    localStorage.setItem('wanderly_draft', JSON.stringify(form));
    setDraftSaved(true);
    setTimeout(() => setDraftSaved(false), 2000);
  };

  const generate = () => {
    if (!destination.trim()) {
      setError('Please enter a destination.');
      return;
    }
    if (!startDate || startDate < today) {
      setError('Please choose a start date that is today or later.');
      return;
    }
    if (vibes.length < 2) {
      setError('Please select at least 2 vibes.');
      return;
    }
    setError('');
    // The data is sent to the next page along with the navigation.
    // The plan is made for the whole group, so the daily budget is the group's budget.
    navigate('/itinerary', {
      state: {
        destination: destination.trim(),
        days,
        budgetPerDay: budgetPerDay * travelers,
        travelers,
        vibes,
        startDate,
      },
    });
  };

  return (
    <div className="min-h-screen bg-background pb-32">
      <div className="max-w-md mx-auto">
        {/* Header */}
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm">
          <div className="flex items-center justify-between px-5 py-3">
            <button onClick={() => navigate(-1)} aria-label="Back" className="press">
              <span className="material-symbols-outlined text-on-surface">arrow_back</span>
            </button>
            <div className="text-center">
              <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Step 1 of 2</p>
              <h1 className="font-serif italic text-xl text-on-surface">Crafting Your Rhythm</h1>
            </div>
            <button onClick={() => setHelpOpen(true)} aria-label="How planning works" className="press">
              <span className="material-symbols-outlined text-on-surface-variant">help</span>
            </button>
          </div>
          {/* Progress bar */}
          <div className="h-1 bg-surface-container-high">
            <div className="h-full w-1/2 bg-primary"></div>
          </div>
        </header>

        {/* Intro */}
        <div className="px-5 mt-5 fade-up">
          <span className="inline-flex items-center gap-1 bg-secondary/15 text-secondary text-[11px] font-bold uppercase tracking-wide px-3 py-1 rounded-full">
            <span className="material-symbols-outlined text-sm">edit_note</span>
            Field Notes • Itinerary Blueprint
          </span>
          <h2 className="font-serif text-4xl font-semibold text-on-surface leading-tight mt-3">
            Where does your curiosity wander?
          </h2>
          <p className="text-on-surface-variant mt-2">
            Define the cadence, boundaries, and textures of your next expedition.
          </p>
        </div>

        {/* 1. Destination */}
        <section className="fade-up mx-5 mt-6 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm" style={{ '--i': 1 }}>
          <div className="flex items-center gap-2 mb-3">
            <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center">1</span>
            <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Primary Destination</span>
          </div>
          <div className="rounded-xl border border-outline-variant bg-surface-container-low px-4 py-2 focus-within:border-primary transition-colors">
            <p className="text-[11px] text-on-surface-variant">City, Region, or Sanctuary</p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={destination}
                onChange={(e) => update('destination', e.target.value)}
                maxLength={80}
                placeholder="e.g. Kyoto, Japan"
                className="flex-1 bg-transparent outline-none font-serif text-xl text-on-surface py-1"
              />
              <span className="material-symbols-outlined text-primary">location_on</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="text-xs text-on-surface-variant">Suggested:</span>
            {SUGGESTIONS.map((s) => (
              <button
                key={s.label}
                onClick={() => update('destination', s.label)}
                className={`press flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-full border transition-colors ${
                  destination === s.label
                    ? 'border-primary text-primary bg-primary/10'
                    : 'border-outline-variant text-on-surface-variant bg-surface-container-low'
                }`}
              >
                <span className="material-symbols-outlined text-sm">{s.icon}</span>
                {s.label}
              </button>
            ))}
          </div>
        </section>

        {/* 2. Dates and duration */}
        <section className="fade-up mx-5 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm" style={{ '--i': 2 }}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center">2</span>
              <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Dates & Duration</span>
            </div>
            <span className="bg-surface-container-high rounded-xl px-3 py-1 font-serif text-primary">
              <span className="text-xl font-semibold">{days}</span>{' '}
              <span className="text-xs font-bold uppercase tracking-wide">{days === 1 ? 'Day' : 'Days'}</span>
            </span>
          </div>

          {/* Start date */}
          <div className="rounded-xl border border-outline-variant bg-surface-container-low px-4 py-2 focus-within:border-primary transition-colors mb-2">
            <p className="text-[11px] text-on-surface-variant">Trip start date</p>
            <input
              type="date"
              value={startDate}
              min={today}
              max={addDaysStr(today, 365)}
              onChange={(e) => update('startDate', e.target.value)}
              className="w-full bg-transparent outline-none text-on-surface py-1"
            />
          </div>
          <p className="text-xs text-on-surface-variant">
            {prettyDate(startDate)} to {prettyDate(endDate)}
          </p>
          <p key={weatherNote} className="fade-up text-xs text-secondary mt-1 mb-4 flex items-start gap-1">
            <span className="material-symbols-outlined text-sm">partly_cloudy_day</span>
            {weatherNote}
          </p>

          {/* D1 – D7 chips */}
          <div className="flex gap-1.5 mb-4">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => {
              const filled = d < days || (days > 7 && d <= 7);
              const current = d === days;
              return (
                <div
                  key={d}
                  className={`flex-1 rounded-lg py-2 text-center text-[11px] font-bold border transition-all duration-300 motion-reduce:transition-none ${
                    filled
                      ? 'bg-primary text-white border-primary'
                      : current
                      ? 'border-primary text-primary bg-white scale-105'
                      : 'border-outline-variant text-on-surface-variant/50 bg-surface-container-low'
                  }`}
                >
                  D{d}
                  <div className="material-symbols-outlined text-[12px] leading-none block">
                    {filled ? 'check' : current ? 'circle' : ''}
                  </div>
                </div>
              );
            })}
          </div>

          <input
            type="range" min="1" max="14" value={days}
            onChange={(e) => update('days', Number(e.target.value))}
            className="w-full accent-primary"
          />
          <div className="flex justify-between text-[11px] text-on-surface-variant mt-1">
            <span>3 Days<br />(Weekend)</span>
            <span className="text-center">7 Days<br />(Balanced)</span>
            <span className="text-right">14 Days<br />(Grand Tour)</span>
          </div>
        </section>

        {/* 3. Budget (per person, the group total is worked out from it) */}
        <Reveal as="section" className="mx-5 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center">3</span>
              <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Estimated Budget</span>
            </div>
            <span className="text-[11px] font-bold bg-gold/30 text-tertiary px-3 py-1 rounded-full">
              {budgetPerDay < 3000 ? 'Frugal Tier' : budgetPerDay < 8000 ? 'Curated Tier' : 'Luxury Tier'}
            </span>
          </div>
          <div className="flex items-end justify-between border-b border-dashed border-outline-variant pb-3">
            <p>
              <span className="font-serif text-4xl font-semibold text-on-surface">
                <CountUp value={total} format={formatINR} duration={350} />
              </span>{' '}
              <span className="text-sm text-on-surface-variant">
                {travelers > 1 ? `for ${travelers} travelers` : 'total'}
              </span>
            </p>
            <p className="font-serif text-xl text-primary text-right">
              <CountUp value={budgetPerDay} format={formatINR} duration={350} />{' '}
              <span className="block text-[10px] text-on-surface-variant font-sans leading-tight">PER PERSON / DAY</span>
            </p>
          </div>

          <input
            type="range" min="1000" max="20000" step="500" value={budgetPerDay}
            onChange={(e) => update('budgetPerDay', Number(e.target.value))}
            className="w-full accent-primary mt-4"
          />

          <div className="grid grid-cols-3 gap-2 mt-3">
            {[
              ['Stay', stay, false],
              ['Dining', dining, true],
              ['Arts & Leisure', leisure, false],
            ].map(([label, amount, highlight]) => (
              <div
                key={label}
                className={`rounded-xl border px-2 py-3 text-center ${
                  highlight ? 'border-primary bg-primary/5' : 'border-outline-variant bg-surface-container-low'
                }`}
              >
                <p className={`text-[10px] font-bold uppercase tracking-wide ${highlight ? 'text-primary' : 'text-on-surface-variant'}`}>
                  {label}
                </p>
                <p className={`font-semibold mt-1 ${highlight ? 'text-primary' : 'text-on-surface'}`}>
                  <CountUp value={amount} format={formatINR} duration={350} />/d
                </p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-on-surface-variant mt-2">The split above is for one person per day.</p>
        </Reveal>

        {/* 4. Who is coming */}
        <Reveal as="section" className="mx-5 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center">4</span>
              <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Who's Coming?</span>
            </div>
            <span className="bg-surface-container-high rounded-xl px-3 py-1 font-serif text-primary">
              <span key={travelers} className="pop-in inline-block text-xl font-semibold">{travelers}</span>{' '}
              <span className="text-xs font-bold uppercase tracking-wide">{travelers === 1 ? 'Traveler' : 'Travelers'}</span>
            </span>
          </div>

          {/* The little travelers */}
          <div className="rounded-xl bg-surface-container-low border border-outline-variant/50 px-3 pt-4 pb-3">
            <Crowd count={travelers} />
            <div className="text-center mt-2">
              <p key={group.name} className="fade-up font-serif text-lg text-primary">{group.name}</p>
              <p className="text-xs text-on-surface-variant">{group.text}</p>
            </div>
          </div>

          {/* Minus, slider and plus */}
          <div className="flex items-center gap-3 mt-4">
            <button
              type="button"
              onClick={() => setTravelers(travelers - 1)}
              disabled={travelers <= 1}
              aria-label="One traveler less"
              className="press shrink-0 w-10 h-10 rounded-full border border-outline-variant bg-surface-container-low text-primary text-xl font-bold flex items-center justify-center disabled:opacity-30"
            >
              -
            </button>
            <input
              type="range" min="1" max={MAX_TRAVELERS} value={travelers}
              onChange={(e) => setTravelers(e.target.value)}
              aria-label="Number of travelers"
              className="flex-1 accent-primary"
            />
            <button
              type="button"
              onClick={() => setTravelers(travelers + 1)}
              disabled={travelers >= MAX_TRAVELERS}
              aria-label="One traveler more"
              className="press shrink-0 w-10 h-10 rounded-full border border-outline-variant bg-surface-container-low text-primary text-xl font-bold flex items-center justify-center disabled:opacity-30"
            >
              +
            </button>
          </div>
          <div className="flex justify-between text-[11px] text-on-surface-variant mt-1 px-1">
            <span>Solo</span>
            <span>6</span>
            <span>{MAX_TRAVELERS}</span>
          </div>

          {travelers > 1 && (
            <p key={travelers} className="fade-up text-xs text-secondary mt-3 flex items-start gap-1">
              <span className="material-symbols-outlined text-sm">groups</span>
              Group budget: {formatINR(budgetPerDay * travelers)} per day for everyone ({formatINR(budgetPerDay)} each).
              The plan's costs will be for the whole group.
            </p>
          )}
        </Reveal>

        {/* 5. Vibes */}
        <Reveal as="section" className="mx-5 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center">5</span>
              <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Vibe & Sensory Preferences</span>
            </div>
            <span className={`text-[11px] italic ${vibes.length >= 2 ? 'text-secondary font-semibold' : 'text-on-surface-variant'}`}>
              {vibes.length >= 2 ? `${vibes.length} selected ✓` : 'Select 2+'}
            </span>
          </div>
          <p className="text-sm text-on-surface-variant mb-4">
            Our travel journal weaves daily micro-narratives matching these tactile inclinations.
          </p>
          <div className="flex flex-wrap gap-2">
            {VIBES.map((v) => {
              const active = vibes.includes(v.name);
              return (
                <button
                  key={v.name}
                  onClick={() => toggleVibe(v.name)}
                  className={`press flex items-center gap-2 pl-3 pr-4 py-2.5 rounded-full text-sm font-semibold border transition-all duration-200 motion-reduce:transition-none ${
                    active
                      ? 'bg-primary text-white border-primary shadow-md scale-[1.03]'
                      : 'bg-surface-container-low text-on-surface border-outline-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-lg">{v.icon}</span>
                  {v.name}
                  {active && <span className="pop-in material-symbols-outlined text-base">check_circle</span>}
                </button>
              );
            })}
          </div>
        </Reveal>

        {/* Traveler's note */}
        <Reveal className="mx-5 mt-4 bg-surface-container border border-outline-variant/40 rounded-2xl p-4 flex gap-3">
          <span className="material-symbols-outlined text-primary">auto_stories</span>
          <div>
            <h3 className="font-serif italic text-lg text-primary">Traveler's Note</h3>
            <p className="text-sm text-on-surface-variant mt-1">
              {destination.trim() ? destination : 'Your destination'} for {days} {days === 1 ? 'day' : 'days'}
              {travelers > 1 ? `, with ${travelers} travelers` : ''}
              {vibes.length > 0
                ? `, shaped around ${vibes.join(', ').toLowerCase()}.`
                : '. Pick a few vibes and we will balance them within your budget.'}
            </p>
          </div>
        </Reveal>

        {error && (
          <p key={error} className="shake mx-5 mt-4 text-sm font-semibold text-red-700">{error}</p>
        )}
      </div>

      {/* Sticky bottom bar */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-surface-container-lowest border-t border-outline-variant/40 px-5 py-3 flex gap-3 z-30">
        <button
          onClick={saveDraft}
          className="press px-5 py-3 rounded-xl border border-outline-variant font-semibold text-on-surface bg-white"
        >
          {draftSaved ? 'Saved ✓' : 'Save Draft'}
        </button>
        <button
          onClick={generate}
          className="press sheen flex-1 bg-primary text-white py-3 rounded-xl font-semibold flex items-center justify-center gap-2 hover:opacity-90"
        >
          Generate Itinerary
          <span className="material-symbols-outlined text-lg">arrow_forward</span>
        </button>
      </div>

      {/* "How planning works" sheet */}
      {helpOpen && (
        <div className="overlay-in fixed inset-0 z-50 bg-black/50 flex items-end justify-center" onClick={() => setHelpOpen(false)}>
          <div
            className="sheet-in w-full max-w-md bg-background rounded-t-3xl p-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Good to know</p>
                <h3 className="font-serif text-2xl font-semibold text-on-surface">How planning works</h3>
              </div>
              <button
                onClick={() => setHelpOpen(false)}
                aria-label="Close"
                className="press w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {HOW_IT_WORKS.map((s, i) => (
                <div key={s.title} className="fade-up flex gap-3 bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-3" style={{ '--i': i + 1 }}>
                  <span className="material-symbols-outlined text-primary text-2xl">{s.icon}</span>
                  <div>
                    <p className="font-semibold text-on-surface">{s.title}</p>
                    <p className="text-sm text-on-surface-variant mt-0.5">{s.text}</p>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs text-on-surface-variant mt-4">
              You can rewrite any single day later, and download the whole plan as a PDF.
            </p>
            <button
              onClick={() => setHelpOpen(false)}
              className="press w-full mt-4 bg-primary text-white py-3 rounded-xl font-semibold hover:opacity-90"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}