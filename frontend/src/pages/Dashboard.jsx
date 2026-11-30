import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import BottomNav from '../components/BottomNav';
import CountUp from '../components/CountUp';
import { useConfirm, useToast } from '../components/Dialogs';
import Avatar from '../components/Avatar';
import { apiRequest, getStoredUser } from '../utils/api';

const formatINR = (n) => '₹' + n.toLocaleString('en-IN');
const FILTERS = ['All', 'Short (1–4 days)', 'Long (5+ days)'];
const THUMBS = [
  'from-primary to-primary-container',
  'from-secondary to-[#8a9a80]',
  'from-tertiary to-tertiary-container',
];

// Total trip cost = every day's stay + that day's activities
function tripTotal(trip) {
  return trip.plan.reduce(
    (sum, d) => sum + d.stay + d.items.reduce((s, i) => s + i.cost, 0),
    0
  );
}

function getUserName() {
  try {
    const u = JSON.parse(localStorage.getItem('wanderly_user'));
    if (u?.name) return u.name.split(' ')[0];
    if (u?.email) return u.email.split('@')[0];
  } catch {
    // ignore, the default name is returned below
  }
  return 'Traveler';
}

// A grey shimmering card, shown while the trips are loading
function SkeletonCard() {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm border-l-4 border-l-primary/30">
      <div className="flex gap-4">
        <div className="skeleton w-24 h-24 shrink-0"></div>
        <div className="flex-1 space-y-3 pt-1">
          <div className="skeleton h-4 w-20"></div>
          <div className="skeleton h-6 w-3/4"></div>
          <div className="skeleton h-3 w-1/2"></div>
        </div>
      </div>
      <div className="skeleton h-14 w-full mt-4"></div>
      <div className="skeleton h-10 w-full mt-3"></div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');

  // Load this user's trips from the server when the page opens
  useEffect(() => {
    let cancelled = false;
    apiRequest('/trips')
      .then((data) => { if (!cancelled) setTrips(data.trips); })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message);
        // The session ended (token expired or invalid), so go back to login
        if (!localStorage.getItem('wanderly_token')) navigate('/login');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [navigate]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  // Search and filter are applied one after the other
  const visible = trips
    .filter((t) => t.destination.toLowerCase().includes(query.toLowerCase().trim()))
    .filter((t) => {
      if (filter === 'All') return true;
      if (filter.startsWith('Short')) return t.days <= 4;
      return t.days >= 5;
    });

  const deleteTrip = async (trip) => {
    const ok = await confirm({
      title: 'Delete this trip?',
      message: `${trip.destination} and its packing list will be removed for good. Journal notes you linked to it will stay.`,
      confirmText: 'Delete trip',
      tone: 'danger',
      icon: 'delete',
    });
    if (!ok) return;
    try {
      await apiRequest(`/trips/${trip.id}`, { method: 'DELETE' });
      setTrips((prev) => prev.filter((t) => t.id !== trip.id));
      toast.success('Trip deleted.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="max-w-md mx-auto">
        {/* Header */}
        <header className="flex items-center justify-between px-5 py-4 sticky top-0 bg-background/95 backdrop-blur-sm z-20">
          <span className="material-symbols-outlined text-primary" aria-hidden="true">menu_book</span>
          <h1 className="font-serif italic text-2xl text-primary">Wanderly</h1>
                    <button onClick={() => navigate('/settings')} aria-label="Settings" title="Settings" className="press rounded-full">
            <Avatar id={getStoredUser().avatar} name={getStoredUser().name} size={36} />
          </button>
        </header>

        {/* Greeting */}
        <section className="px-5 mt-2 fade-up" style={{ '--i': 0 }}>
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            Field Dispatch & Logs
          </p>
          <h2 className="font-serif text-4xl font-semibold text-on-surface mt-2">
            {greeting}, {getUserName()}
          </h2>
          <p className="text-on-surface-variant mt-1">Your travel journals & upcoming odysseys</p>
        </section>

        {/* Plan new trip CTA */}
        <section className="mx-5 mt-6 bg-primary-container rounded-3xl p-6 text-white relative overflow-hidden fade-up" style={{ '--i': 1 }}>
          <div className="float absolute -right-10 -bottom-10 w-40 h-40 rounded-full border border-white/20"></div>
          <div className="float absolute -right-4 -bottom-4 w-24 h-24 rounded-full border border-white/20" style={{ animationDelay: '0.8s' }}></div>
          <span className="inline-flex items-center gap-1 bg-white/20 text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full">
            <span className="material-symbols-outlined text-sm">edit_note</span>
            Curated AI Atelier
          </span>
          <h3 className="font-serif text-3xl font-semibold mt-3">Plan a New Journey</h3>
          <p className="text-white/90 text-sm mt-2 max-w-[16rem]">
            Synthesize bespoke routes, slow living sanctuaries, and culinary paths in seconds.
          </p>
          <button
            onClick={() => navigate('/planner')}
            className="press sheen mt-4 bg-white text-primary font-semibold px-5 py-2.5 rounded-xl relative hover:bg-white/90"
          >
            Start planning →
          </button>
        </section>

        {/* Search */}
        <div className="mx-5 mt-5 flex items-center gap-3 bg-surface-container-lowest border border-outline-variant rounded-xl px-4 py-3 focus-within:border-primary transition-colors fade-up" style={{ '--i': 2 }}>
          <span className="material-symbols-outlined text-on-surface-variant">search</span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by city or country..."
            className="flex-1 bg-transparent outline-none text-on-surface"
          />
        </div>

        {/* Filter chips */}
        <div className="flex gap-2 overflow-x-auto px-5 mt-4 pb-1 fade-up" style={{ '--i': 3 }}>
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`press shrink-0 px-4 py-1.5 rounded-full text-sm font-semibold border transition-colors ${
                filter === f
                  ? 'bg-primary text-white border-primary'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
              }`}
            >
              {f}
              {f === 'All' && ` (${trips.length})`}
            </button>
          ))}
        </div>

        {/* Trip cards */}
        <section className="px-5 mt-5 space-y-4">
          {loading && (
            <>
              <SkeletonCard />
              <SkeletonCard />
            </>
          )}

          {!loading && error && (
            <div className="shake flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-sm">
              <span className="material-symbols-outlined text-lg">error</span>
              <span>{error}</span>
            </div>
          )}

          {!loading && !error && trips.length === 0 && (
            <div className="pop-in text-center bg-surface-container-lowest border border-dashed border-outline-variant rounded-2xl py-10 px-6">
              <span className="float material-symbols-outlined text-5xl text-primary/60">luggage</span>
              <h3 className="font-serif text-xl font-semibold text-on-surface mt-2">No journeys yet</h3>
              <p className="text-sm text-on-surface-variant mt-1">
                Plan your first trip and save it. It will appear here.
              </p>
            </div>
          )}

          {!loading && trips.length > 0 && visible.length === 0 && (
            <p className="pop-in text-center text-sm text-on-surface-variant py-6">
              No trips match your search or filter.
            </p>
          )}

          {visible.map((trip, i) => (
            <div
              key={trip.id}
              className="lift fade-up bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm border-l-4 border-l-primary"
              style={{ '--i': Math.min(i, 6) }}
            >
              <div className="flex gap-4">
                {/* No photo yet, so a gradient tile with the first letter */}
                <div className={`w-24 h-24 shrink-0 rounded-xl bg-gradient-to-br ${THUMBS[i % THUMBS.length]} flex items-center justify-center`}>
                  <span className="font-serif text-5xl text-white/90">{trip.destination.charAt(0).toUpperCase()}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 bg-secondary/15 text-secondary text-[11px] font-bold px-2 py-0.5 rounded-full">
                      <span className="material-symbols-outlined text-sm">check_circle</span>
                      Saved
                    </span>
                    <button onClick={() => deleteTrip(trip)} aria-label={`Delete trip to ${trip.destination}`} className="press">
                      <span className="material-symbols-outlined text-on-surface-variant text-xl hover:text-red-700 transition-colors">delete</span>
                    </button>
                  </div>
                  <h3 className="font-serif text-xl font-semibold text-on-surface mt-1 truncate">{trip.destination}</h3>
                  <p className="text-xs text-on-surface-variant flex items-center gap-1 mt-1">
                    <span className="material-symbols-outlined text-sm text-primary">calendar_today</span>
                    {new Date(trip.savedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 mt-4 bg-surface-container rounded-xl py-3 text-center">
                <div className="border-r border-outline-variant/50">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">Duration</p>
                  <p className="font-semibold text-on-surface">{trip.days} {trip.days === 1 ? 'Day' : 'Days'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">Budget Allocation</p>
                  <p className="font-semibold text-primary">
                    <CountUp value={tripTotal(trip)} format={formatINR} duration={900} />
                  </p>
                </div>
              </div>

              <button
                onClick={() => navigate('/itinerary', { state: { savedTrip: trip } })}
                className="press w-full mt-3 bg-primary text-white py-2.5 rounded-xl font-semibold flex items-center justify-center gap-2 hover:opacity-90"
              >
                <span className="material-symbols-outlined text-lg">map</span>
                View Itinerary
              </button>
            </div>
          ))}
        </section>
      </div>

      <BottomNav active="Trips" />
    </div>
  );
}