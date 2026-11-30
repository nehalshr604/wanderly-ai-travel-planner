import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { apiRequest, isLoggedIn } from '../utils/api';
import CountUp from '../components/CountUp';
import Reveal from '../components/Reveal';
import { useToast } from '../components/Dialogs';

const COLORS = { Stay: '#99411c', Food: '#54634c', Transport: '#d4a574', Activities: '#79542b' };
const INSPIRATION = ['Tea ceremony tasting', 'More outdoor adventure', 'Slower morning pacing'];
const LOADING_MESSAGES = [
  'Researching your destination...',
  'Choosing places that match your style...',
  'Checking the weather...',
  'Balancing your daily budget...',
  'Putting the days in order...',
];

const formatINR = (n) => '₹' + n.toLocaleString('en-IN');
const tempText = (w) => (w && w.temp != null ? `${w.temp}°C` : '--');
const shortDate = (iso) =>
  iso
    ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
    : '';
const isWebLink = (url) => typeof url === 'string' && /^https?:\/\//i.test(url);

export default function Itinerary() {
  const navigate = useNavigate();
  const toast = useToast();
  const { state } = useLocation(); // data sent by Planner, Dashboard or Packing

  const incoming = state?.savedTrip || null; // a trip we already have (Dashboard, Packing, or after generating)
  const hasInput = !!state?.destination && !incoming; // fresh request from the Planner

  const [trip, setTrip] = useState(incoming);
  const [status, setStatus] = useState(incoming ? 'ready' : hasInput ? 'loading' : 'invalid');
  const [errorMsg, setErrorMsg] = useState('');
  const [msgIndex, setMsgIndex] = useState(0);
  const [selected, setSelected] = useState(0); // which day is visible (index)
  const [editDay, setEditDay] = useState(null); // which day the modal is open for
  const [instruction, setInstruction] = useState('');
  const [regenLoading, setRegenLoading] = useState(false);
  const [regenError, setRegenError] = useState('');
  const [staysLoading, setStaysLoading] = useState(false);
  const [staysError, setStaysError] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [saved, setSaved] = useState(!!incoming?.id); // only a trip with an id is saved
  const [saving, setSaving] = useState(false);
  const started = useRef(false); // stops a double AI call in development

  // ---------- Generate the itinerary with AI ----------
  const generate = async () => {
    setStatus('loading');
    setErrorMsg('');
    try {
      const data = await apiRequest('/ai/itinerary', {
        method: 'POST',
        body: {
          destination: state.destination,
          days: state.days,
          budgetPerDay: state.budgetPerDay,
          vibes: state.vibes,
          travelers: state.travelers,
          startDate: state.startDate,
        },
      });
      setTrip(data.trip);
      setSelected(0);
      setSaved(false);
      setStatus('ready');
      // Replace the page state with the new trip, so a refresh or the Back button
      // does not call the AI again for the same request
      navigate('/itinerary', { replace: true, state: { savedTrip: data.trip } });
    } catch (err) {
      setErrorMsg(err.message);
      setStatus('error');
    }
  };

  // Start generating once when the page opens
  useEffect(() => {
    if (status === 'loading' && !started.current) {
      started.current = true;
      generate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rotate the loading messages
  useEffect(() => {
    if (status !== 'loading') return;
    const timer = setInterval(() => setMsgIndex((i) => (i + 1) % LOADING_MESSAGES.length), 3500);
    return () => clearInterval(timer);
  }, [status]);

  // If the session ended, go back to login
  useEffect(() => {
    if (status === 'error' && !isLoggedIn()) navigate('/login');
  }, [status, navigate]);

  // ---------- Edit / Regenerate one day with AI ----------
  const closeModal = () => {
    if (regenLoading) return;
    setEditDay(null);
    setInstruction('');
    setRegenError('');
  };

  const regenerate = async () => {
    const text = instruction.trim();
    if (!text) return;
    setRegenLoading(true);
    setRegenError('');

    try {
      const current = trip.plan[editDay];
      const data = await apiRequest('/ai/regenerate-day', {
        method: 'POST',
        body: {
          destination: trip.destination,
          days: trip.days,
          budgetPerDay: trip.budgetPerDay,
          vibes: trip.vibes,
           travelers: trip.travelers || 1,
          dayIndex: editDay,
          instruction: text,
          currentDay: {
            title: current.title,
            items: current.items.map(({ time, title, category }) => ({ time, title, category })),
          },
          // Places on the other days, so the AI does not repeat them
          otherPlaces: trip.plan
            .filter((_, i) => i !== editDay)
            .flatMap((d) => d.items.map((it) => it.title)),
        },
      });

      // Replace only this day. The date and weather of the day stay as they were.
      setTrip((prev) => ({
        ...prev,
        plan: prev.plan.map((d, i) =>
          i !== editDay ? d : { ...data.day, date: d.date, weather: d.weather, revised: text }
        ),
      }));
      setSaved(false); // the trip changed, so allow saving again
      setEditDay(null);
      setInstruction('');
      toast.success(`Day ${current.day} was rewritten. Save the trip to keep the change.`);
    } catch (err) {
      setRegenError(err.message);
    } finally {
      setRegenLoading(false);
    }
  };

  // ---------- Find real places to stay (web search) ----------
  const findStays = async () => {
    setStaysLoading(true);
    setStaysError('');
    try {
      const data = await apiRequest('/ai/stays', {
        method: 'POST',
        body: { destination: trip.destination, budgetPerDay: trip.budgetPerDay },
      });
      setTrip((prev) => ({ ...prev, stays: data.stays }));
      setSaved(false); // the stays are saved together with the trip
    } catch (err) {
      setStaysError(err.message);
    } finally {
      setStaysLoading(false);
    }
  };

  // ---------- Download the trip as a PDF ----------
  const downloadPdf = async () => {
    if (pdfLoading) return;
    setPdfLoading(true);
    setPdfError('');
    try {
      // The PDF library is loaded only now, so the other pages stay light
      const { downloadTripPdf } = await import('../utils/tripPdf');
      downloadTripPdf(trip);
      toast.success('Your PDF is ready. Check your downloads.');
    } catch (err) {
      console.error('PDF failed:', err);
      setPdfError('We could not create the PDF. Please try again.');
    } finally {
      setPdfLoading(false);
    }
  };

  // ---------- Save trip (to the database). Returns the saved trip, or null if it failed ----------
  // announce is true only when the user pressed the Save button, so the toast does not appear
  // when the trip is saved quietly before opening the packing list.
  const saveTrip = async (announce = false) => {
    setSaving(true);
    try {
      // The packing list is saved by the Packing page, so it is not sent from here
      const { packing, ...body } = trip;
      // Saved before? Update it. Otherwise create a new one.
      const data = trip.id
        ? await apiRequest(`/trips/${trip.id}`, { method: 'PUT', body })
        : await apiRequest('/trips', { method: 'POST', body });
      setTrip(data.trip);
      setSaved(true);
      // Keep the page state in sync, so Back and refresh show this saved trip
      navigate('/itinerary', { replace: true, state: { savedTrip: data.trip } });
      if (announce) toast.success('Trip saved to My Trips.');
      return data.trip;
    } catch (err) {
      toast.error(err.message || 'Unable to save this trip. Please try again.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  // The packing list belongs to a saved trip, so save first if needed
  const openPacking = async () => {
    if (saving) return;
    let current = trip;
    if (!trip.id || !saved) {
      current = await saveTrip();
      if (!current) return; // the error is already shown
    }
    navigate('/packing', { state: { trip: current } });
  };

  // ---------- Screens before the itinerary is ready ----------
  if (status === 'invalid') {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-serif text-3xl text-primary">No itinerary to show</h1>
        <p className="text-on-surface-variant">Start by planning a new journey.</p>
        <button onClick={() => navigate('/planner')} className="press bg-primary text-white px-6 py-3 rounded-xl font-semibold">
          Go to Planner
        </button>
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-6 px-6 text-center">
        <div className="relative w-24 h-24 flex items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-primary/20 ring-pulse"></span>
          <span className="absolute inset-0 rounded-full bg-primary/20 ring-pulse" style={{ animationDelay: '1.1s' }}></span>
          <span className="float relative w-20 h-20 rounded-full bg-primary text-white flex items-center justify-center shadow-lg">
            <span className="material-symbols-outlined text-4xl">flight_takeoff</span>
          </span>
        </div>
        <h1 className="font-serif text-3xl text-primary">Crafting your itinerary</h1>
        <p key={msgIndex} className="fade-up text-on-surface-variant min-h-[1.5rem]">{LOADING_MESSAGES[msgIndex]}</p>
        <div className="skeleton w-48 h-1.5"></div>
        <p className="text-xs text-on-surface-variant">This can take up to a minute.</p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="pop-in material-symbols-outlined text-5xl text-primary">error</span>
        <h1 className="font-serif text-3xl text-primary">We hit a snag</h1>
        <p className="text-on-surface-variant max-w-xs">{errorMsg}</p>
        <div className="flex gap-3 mt-2">
          <button onClick={() => navigate('/planner')} className="press px-5 py-3 rounded-xl border border-outline-variant font-semibold bg-white">
            Back to Planner
          </button>
          <button onClick={generate} className="press px-5 py-3 rounded-xl bg-primary text-white font-semibold">
            Try Again
          </button>
        </div>
      </div>
    );
  }

  // ---------- The itinerary (status === 'ready') ----------
  const day = trip.plan[selected];
  const hasTypical = trip.plan.some((d) => d.weather?.source === 'typical');
  const stays = trip.stays; // undefined = never searched, [] = searched but nothing found
  const packingTotal = trip.packing ? trip.packing.categories.reduce((sum, c) => sum + c.items.length, 0) : 0;
  const packingDone = trip.packing ? trip.packing.packed.length : 0;

  const totals = { Stay: 0, Food: 0, Transport: 0, Activities: 0 };
  trip.plan.forEach((d) => {
    totals.Stay += d.stay;
    d.items.forEach((item) => { totals[item.category] += item.cost; });
  });
  const chartData = Object.entries(totals).map(([name, value]) => ({ name, value }));
  const grandTotal = chartData.reduce((sum, c) => sum + c.value, 0);
  const dayTotal = day.stay + day.items.reduce((sum, i) => sum + i.cost, 0);

  return (
    <div className="min-h-screen bg-background pb-32">
      <div className="max-w-md mx-auto">
        {/* Header */}
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm flex items-center justify-between px-5 py-3 border-b border-outline-variant/30">
          <button onClick={() => navigate(trip.id ? '/dashboard' : '/planner')} aria-label="Back" className="press">
            <span className="material-symbols-outlined text-on-surface">arrow_back</span>
          </button>
          <h1 className="font-serif italic text-2xl text-primary">Wanderly</h1>
          <button onClick={downloadPdf} disabled={pdfLoading} aria-label="Download PDF" title="Download PDF" className="press disabled:opacity-50">
            <span className="material-symbols-outlined text-primary">download</span>
          </button>
        </header>

        {/* Trip summary */}
        <section className="px-5 mt-5">
          <span className="fade-up inline-block bg-secondary/15 text-secondary text-[11px] font-bold uppercase tracking-wide px-3 py-1 rounded-full" style={{ '--i': 0 }}>
            ● Curated Itinerary
          </span>
          <h2 className="fade-up font-serif text-3xl font-semibold text-on-surface mt-3 leading-tight" style={{ '--i': 1 }}>
            {trip.days} {trip.days === 1 ? 'Day' : 'Days'} in {trip.destination}
          </h2>
          {trip.plan[0]?.date && (
            <p className="fade-up text-sm text-on-surface-variant mt-1" style={{ '--i': 2 }}>
              {shortDate(trip.plan[0].date)} to {shortDate(trip.plan[trip.plan.length - 1].date)}
            </p>
          )}
                    <div className="flex flex-wrap gap-2 mt-3">
            {(trip.travelers || 1) > 1 && (
              <span className="pop-in inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full bg-primary/10 text-primary">
                <span className="material-symbols-outlined text-sm">group</span>
                {trip.travelers} travelers · {formatINR(Math.round(trip.budgetPerDay / trip.travelers))} per person/day
              </span>
            )}
            {trip.vibes.map((v, i) => (
              <span key={v} className="pop-in text-xs font-medium px-3 py-1 rounded-full bg-surface-container-high text-on-surface-variant" style={{ '--i': i + 3 }}>
                {v}
              </span>
            ))}
          </div>

          <div className="fade-up grid grid-cols-3 gap-2 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-3 text-center" style={{ '--i': 4 }}>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">Est. Budget</p>
              <p className="font-serif text-lg text-primary font-semibold">
                <CountUp value={grandTotal} format={formatINR} />
              </p>
            </div>
            <div className="border-x border-outline-variant/50">
              <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">Per Day</p>
              <p className="font-serif text-lg text-on-surface font-semibold">
                <CountUp value={trip.budgetPerDay} format={formatINR} />
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                {day.weather?.source === 'typical' ? 'Typical' : 'Forecast'}
              </p>
              <p className="font-serif text-lg text-on-surface font-semibold">{tempText(day.weather)}</p>
            </div>
          </div>
          <p className="text-[11px] text-on-surface-variant mt-2">
            Costs are AI estimates. Please verify prices before booking.
          </p>
        </section>

        {/* Weather strip = day selector */}
        <section className="mt-6">
          <div className="flex items-center justify-between px-5 mb-2">
            <h3 className="text-xs font-bold uppercase tracking-widest text-primary">Atmosphere & Climate</h3>
            <span className="text-[11px] italic text-on-surface-variant">Tap a day</span>
          </div>
          <div className="flex gap-2 overflow-x-auto px-5 pb-2">
            {trip.plan.map((d, i) => (
              <button
                key={d.day}
                onClick={() => setSelected(i)}
                className={`press pop-in shrink-0 w-24 rounded-xl border py-3 text-center transition-all duration-200 ${
                  i === selected
                    ? 'border-primary bg-primary/10 shadow-md -translate-y-0.5'
                    : 'border-outline-variant bg-surface-container-lowest'
                }`}
                style={{ '--i': i }}
              >
                <p className={`text-[10px] font-bold uppercase ${i === selected ? 'text-primary' : 'text-on-surface-variant'}`}>
                  Day {d.day}
                </p>
                {d.date && <p className="text-[10px] text-on-surface-variant">{shortDate(d.date)}</p>}
                <span
                  className={`material-symbols-outlined text-2xl my-1 block ${
                    i === selected ? 'text-primary float' : 'text-on-surface-variant'
                  }`}
                >
                  {d.weather?.icon || 'cloud_off'}
                </span>
                <p className="text-sm font-semibold text-on-surface">{tempText(d.weather)}</p>
                <p className="text-[10px] text-on-surface-variant">{d.weather?.label}</p>
                {d.weather?.source === 'typical' && (
                  <p className="text-[9px] font-bold uppercase tracking-wide text-tertiary">Typical</p>
                )}
                {d.weather?.rain != null && (
                  <p className="text-[10px] text-secondary">{d.weather.rain}% rain</p>
                )}
              </button>
            ))}
          </div>
          <div className="px-5 mt-1">
            {hasTypical && (
              <p className="text-[11px] text-on-surface-variant">
                "Typical" days are beyond the 16-day forecast window. They show the weather on the same dates last year.
              </p>
            )}
            <p className="text-[11px] text-on-surface-variant mt-1">
              Weather data by{' '}
              <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline text-primary">
                Open-Meteo.com
              </a>
            </p>
          </div>
        </section>

        {/* Day timeline. The key makes it play again every time you pick another day. */}
        <section className="px-5 mt-6">
          <div key={selected}>
            <div className="fade-up flex items-end justify-between mb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-primary">
                  Day {day.day}{day.date ? ` • ${shortDate(day.date)}` : ''}
                </p>
                <h3 className="font-serif text-2xl text-on-surface font-semibold">{day.title}</h3>
              </div>
              <span className="text-xs font-bold text-primary bg-surface-container-high px-3 py-1 rounded-full">
                <CountUp value={dayTotal} format={formatINR} duration={600} />
              </span>
            </div>

            {day.revised && (
              <div className="pop-in flex items-start gap-2 mb-4 bg-secondary/10 border border-secondary/30 rounded-xl px-3 py-2">
                <span className="material-symbols-outlined text-secondary text-lg">auto_fix_high</span>
                <p className="text-xs text-on-surface-variant">
                  <span className="font-bold text-secondary">Revised: </span>{day.revised}
                </p>
              </div>
            )}

            <div className="border-l-2 border-primary/30 ml-2 pl-5 space-y-4">
              {day.items.map((item, i) => (
                <div
                  key={item.id}
                  className="fade-up relative bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-4 shadow-sm"
                  style={{ '--i': i + 1 }}
                >
                  <span className="absolute -left-[27px] top-5 w-3 h-3 rounded-full bg-primary ring-4 ring-background"></span>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-primary">{item.time}</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant">
                      {formatINR(item.cost)}
                    </span>
                  </div>
                  <h4 className="font-serif text-lg font-semibold text-on-surface mt-1">{item.title}</h4>
                  <p className="text-sm text-on-surface-variant mt-1">{item.desc}</p>
                  <span className="inline-block mt-2 text-[10px] font-bold uppercase tracking-wide" style={{ color: COLORS[item.category] }}>
                    ● {item.category}
                  </span>
                </div>
              ))}

              {/* Stay card */}
              <div
                className="fade-up relative bg-surface-container border border-outline-variant/40 rounded-xl p-4"
                style={{ '--i': day.items.length + 1 }}
              >
                <span className="absolute -left-[27px] top-5 w-3 h-3 rounded-full bg-secondary ring-4 ring-background"></span>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-secondary">Overnight Stay</span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-on-surface-variant">
                    {formatINR(day.stay)}
                  </span>
                </div>
                <p className="text-sm text-on-surface-variant mt-1">Estimated cost for one night's stay.</p>
              </div>
            </div>
          </div>

          <button
            onClick={() => setEditDay(selected)}
            className="press w-full mt-5 flex items-center justify-center gap-2 py-3 rounded-xl border border-primary text-primary font-semibold bg-white hover:bg-primary/5"
          >
            <span className="material-symbols-outlined text-lg">edit_note</span>
            Edit / Regenerate This Day
          </button>
        </section>

        {/* Budget breakdown */}
        <Reveal as="section" className="mx-5 mt-8 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-serif text-xl font-semibold text-on-surface">Budget Breakdown</h3>
            <span className="font-serif text-primary font-semibold">
              <CountUp value={grandTotal} format={formatINR} />
            </span>
          </div>

          <div className="relative h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={60} outerRadius={85} paddingAngle={2} stroke="none">
                  {chartData.map((c) => <Cell key={c.name} fill={COLORS[c.name]} />)}
                </Pie>
                <Tooltip formatter={(v) => formatINR(v)} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">Total</span>
              <span className="font-serif text-lg font-semibold text-on-surface">
                <CountUp value={grandTotal} format={formatINR} />
              </span>
            </div>
          </div>

          <div className="mt-3 space-y-3">
            {chartData.map((c, i) => {
              const percent = grandTotal ? Math.round((c.value / grandTotal) * 100) : 0;
              return (
                <div key={c.name}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-on-surface-variant">
                      <span className="w-3 h-3 rounded-full" style={{ background: COLORS[c.name] }}></span>
                      {c.name}
                    </span>
                    <span className="font-semibold text-on-surface">
                      {formatINR(c.value)}{' '}
                      <span className="text-xs font-normal text-on-surface-variant">({percent}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 mt-1.5 rounded-full bg-surface-container-high overflow-hidden">
                    <div
                      className="grow-x h-full rounded-full"
                      style={{ width: `${percent}%`, background: COLORS[c.name], '--i': i }}
                    ></div>
                  </div>
                </div>
              );
            })}
          </div>
        </Reveal>

        {/* Where to stay (real places found on the web) */}
        <Reveal as="section" className="mx-5 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">hotel</span>
            <h3 className="font-serif text-xl font-semibold text-on-surface">Where to Stay</h3>
          </div>
          <p className="text-xs text-on-surface-variant mt-1">
            Real places for {trip.destination.split(',')[0]} found on the web. Prices and availability are not live, so please check the website and book on your own.
          </p>

          {staysError && (
            <div className="pop-in flex items-start gap-2 mt-3 bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-sm">
              <span className="material-symbols-outlined text-lg">error</span>
              <span>{staysError}</span>
            </div>
          )}

          {staysLoading && (
            <div className="mt-3 space-y-3">
              <div className="skeleton h-24 w-full"></div>
              <div className="skeleton h-24 w-full"></div>
              <p className="text-center text-xs text-on-surface-variant">Searching the web for places to stay...</p>
            </div>
          )}

          {!staysLoading && stays === undefined && (
            <button
              onClick={findStays}
              className="press w-full mt-3 flex items-center justify-center gap-2 py-3 rounded-xl bg-primary text-white font-semibold hover:opacity-90"
            >
              <span className="material-symbols-outlined text-lg">search</span>
              Find stay options
            </button>
          )}

          {!staysLoading && stays && stays.length === 0 && (
            <p className="text-sm text-on-surface-variant mt-3">
              We could not find reliable stay options for this destination. You can try again, or search on a travel website directly.
            </p>
          )}

          {!staysLoading && stays && stays.length > 0 && (
            <div className="mt-3 space-y-3">
              {stays.map((s, i) => (
                <div
                  key={`${s.name}-${s.sourceUrl}`}
                  className="fade-up lift bg-surface-container border border-outline-variant/40 rounded-xl p-3"
                  style={{ '--i': i }}
                >
                  <h4 className="font-serif text-lg font-semibold text-on-surface">{s.name}</h4>
                  {s.area && (
                    <p className="text-xs text-on-surface-variant flex items-center gap-1 mt-0.5">
                      <span className="material-symbols-outlined text-sm text-primary">location_on</span>
                      {s.area}
                    </p>
                  )}
                  {s.why && <p className="text-sm text-on-surface-variant mt-2">{s.why}</p>}
                  <div className="flex items-center justify-between gap-2 mt-3">
                    <span className="text-xs font-semibold text-on-surface">
                      {s.priceText ? `Listed: ${s.priceText}` : 'Price not listed'}
                    </span>
                    {isWebLink(s.sourceUrl) && (
                      <a
                        href={s.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-primary underline"
                      >
                        View on {s.sourceName || 'source'}
                        <span className="material-symbols-outlined text-sm">open_in_new</span>
                      </a>
                    )}
                  </div>
                </div>
              ))}
              <button onClick={findStays} className="press text-xs font-semibold text-primary underline">
                Search again
              </button>
            </div>
          )}
        </Reveal>

        {/* Download as PDF */}
        <Reveal className="mx-5 mt-4">
          <button
            onClick={downloadPdf}
            disabled={pdfLoading}
            className="lift press w-full flex items-center gap-3 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 text-left shadow-sm disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-primary text-3xl">picture_as_pdf</span>
            <div className="flex-1">
              <p className="font-serif text-lg font-semibold text-on-surface">
                {pdfLoading ? 'Creating your PDF...' : 'Download as PDF'}
              </p>
              <p className="text-xs text-on-surface-variant">
                Itinerary, weather, budget{trip.stays?.length ? ', stays' : ''}{trip.packing ? ' and packing list' : ''} in one file
              </p>
            </div>
            <span className="material-symbols-outlined text-primary">download</span>
          </button>
          {pdfError && <p className="mt-2 text-xs font-semibold text-red-700">{pdfError}</p>}
        </Reveal>

        {/* Packing list link */}
        <Reveal className="mx-5 mt-4" delay={80}>
          <button
            onClick={openPacking}
            disabled={saving}
            className="lift press w-full flex items-center gap-3 bg-surface-container border border-outline-variant/40 rounded-2xl p-4 text-left disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-primary text-3xl">luggage</span>
            <div className="flex-1">
              <p className="font-serif text-lg font-semibold text-on-surface">Packing Checklist</p>
              <p className="text-xs text-on-surface-variant">
                {trip.packing
                  ? `${packingDone} of ${packingTotal} items packed`
                  : `AI list for ${trip.destination.split(',')[0]} based on weather. Your trip is saved when you open it.`}
              </p>
            </div>
            <span className="material-symbols-outlined text-primary">arrow_forward</span>
          </button>
        </Reveal>
      </div>

      {/* Sticky bottom bar */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-surface-container-lowest border-t border-outline-variant/40 px-5 py-3 flex gap-3 z-30">
        <button
          key={saved ? 'saved' : 'unsaved'}
          onClick={() => saveTrip(true)}
          disabled={saved || saving}
          className={`press px-5 py-3 rounded-xl border font-semibold disabled:opacity-60 ${
            saved ? 'pop-in border-secondary text-secondary bg-secondary/10' : 'border-outline-variant text-on-surface bg-white'
          }`}
        >
          {saving ? 'Saving...' : saved ? 'Saved ✓' : 'Save Trip'}
        </button>
        <button
          onClick={() => navigate('/dashboard')}
          className="press flex-1 bg-primary text-white py-3 rounded-xl font-semibold flex items-center justify-center gap-2 hover:opacity-90"
        >
          My Trips
          <span className="material-symbols-outlined text-lg">arrow_forward</span>
        </button>
      </div>

      {/* Edit modal */}
      {editDay !== null && (
        <div className="overlay-in fixed inset-0 z-50 bg-black/50 flex items-end justify-center" onClick={closeModal}>
          <div
            className="sheet-in w-full max-w-md bg-background rounded-t-3xl p-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Field Revision</p>
                <h3 className="font-serif text-2xl font-semibold text-on-surface">Edit Itinerary Dispatch</h3>
                <p className="text-sm text-on-surface-variant">
                  Day {trip.plan[editDay].day} • {trip.plan[editDay].title}
                </p>
              </div>
              <button onClick={closeModal} aria-label="Close" className="press w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center">
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <div className="mt-4 bg-surface-container border border-outline-variant/40 rounded-xl p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-primary mb-1">Current day's plan (read-only)</p>
              <h4 className="font-serif text-lg font-semibold">{trip.plan[editDay].items[0].title}</h4>
              <p className="text-sm text-on-surface-variant mt-1">{trip.plan[editDay].items[0].desc}</p>
              <p className="text-xs text-on-surface-variant mt-2 pt-2 border-t border-outline-variant/50">
                {trip.plan[editDay].items.length} curated stops
              </p>
            </div>

            <label className="block text-sm font-semibold text-on-surface mt-4">What would you like to change?</label>
            <textarea
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              rows={3}
              maxLength={300}
              placeholder="e.g. Replace the museum visit with something more adventurous, or shift lunch to 1:00 PM..."
              className="w-full mt-2 p-3 rounded-xl border border-outline-variant bg-surface-container-lowest outline-none focus:border-primary text-sm"
            />

            <p className="text-xs text-on-surface-variant mt-3 mb-2">Inspiration prompts:</p>
            <div className="flex flex-wrap gap-2">
              {INSPIRATION.map((p) => (
                <button
                  key={p}
                  onClick={() => setInstruction(p)}
                  className="press text-xs px-3 py-1.5 rounded-full bg-surface-container-high text-on-surface-variant"
                >
                  + {p}
                </button>
              ))}
            </div>

            {regenError && (
              <div className="pop-in flex items-start gap-2 mt-4 bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-sm">
                <span className="material-symbols-outlined text-lg">error</span>
                <span>{regenError}</span>
              </div>
            )}

            <div className="flex gap-3 mt-5">
              <button onClick={closeModal} disabled={regenLoading} className="press px-5 py-3 rounded-xl border border-outline-variant font-semibold bg-white disabled:opacity-50">
                Cancel
              </button>
              <button
                onClick={regenerate}
                disabled={regenLoading || !instruction.trim()}
                className="press flex-1 bg-primary text-white py-3 rounded-xl font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {regenLoading ? (
                  <>
                    <span className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                    Regenerating...
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-lg">auto_fix_high</span>
                    Regenerate This Day
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}