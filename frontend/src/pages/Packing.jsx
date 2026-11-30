import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiRequest } from '../utils/api';
import { useConfirm, useToast } from '../components/Dialogs';

const CUSTOM_CATEGORY = 'Your Additions';
const MAX_ITEMS = 150;

export default function Packing() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { state } = useLocation(); // { trip } sent by the Itinerary page
  const initialTrip = state?.trip || null;

  const [trip, setTrip] = useState(initialTrip);
  const [packing, setPacking] = useState(initialTrip?.packing || null);
  // We always load the latest copy from the server first, so we never show an old list
  const [status, setStatus] = useState(initialTrip?.id ? 'loading' : 'invalid');
  const [loadError, setLoadError] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error
  const [closed, setClosed] = useState({}); // {categoryName: true} means collapsed
  const [onlyUnpacked, setOnlyUnpacked] = useState(false);
  const [newItem, setNewItem] = useState('');
  const [addError, setAddError] = useState('');
  const dirty = useRef(false); // true when there are changes not yet saved

  const persist = (value) =>
    apiRequest(`/trips/${trip.id}`, { method: 'PUT', body: { packing: value } });

  // ---------- Load the latest packing list from the server ----------
  useEffect(() => {
    if (status !== 'loading') return;
    let cancelled = false;
    apiRequest(`/trips/${initialTrip.id}`)
      .then((data) => {
        if (cancelled) return;
        setTrip(data.trip);
        setPacking(data.trip.packing || null);
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err.message);
        setStatus('error');
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- Save changes to the server (after a short pause) ----------
  useEffect(() => {
    if (!dirty.current || !packing || !trip?.id) return;
    setSaveState('saving');
    const timer = setTimeout(async () => {
      try {
        await persist(packing);
        dirty.current = false;
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    }, 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packing]);

  // Every user change goes through here, so we know there is something to save
  const change = (next) => {
    dirty.current = true;
    setPacking(next);
  };

  const retrySave = async () => {
    setSaveState('saving');
    try {
      await persist(packing);
      dirty.current = false;
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  };

  const goBack = async () => {
    // Save anything still waiting before leaving the page
    if (dirty.current && packing && trip?.id) {
      try {
        await persist(packing);
        dirty.current = false;
      } catch {
        // If saving fails we still leave, the list on the server stays as it was
      }
    }
    navigate('/itinerary', { state: { savedTrip: { ...trip, packing } } });
  };

  // ---------- Create the list with AI ----------
  const createList = async () => {
    if (packing) {
      const ok = await confirm({
        title: 'Create a new list?',
        message: 'Your own additions will be kept, but the ticks on the other items will reset.',
        confirmText: 'Create new list',
        icon: 'auto_awesome',
      });
      if (!ok) return;
    }
    setCreating(true);
    setCreateError('');
    try {
      // Send only the days that have real weather data
      const weather = (trip.plan || [])
        .filter((d) => d.weather && d.weather.source !== 'none' && d.weather.temp != null)
        .map((d) => ({
          tempMin: d.weather.tempMin,
          tempMax: d.weather.tempMax,
          rain: d.weather.rain,
          label: d.weather.label,
        }));

      const data = await apiRequest('/ai/packing', {
        method: 'POST',
        body: { destination: trip.destination, days: trip.days, vibes: trip.vibes, weather },
      });

      // Keep the user's own items when the list is created again
      const custom = packing?.categories.find((c) => c.name === CUSTOM_CATEGORY);
      const keepCustom = custom && custom.items.length > 0;
      change({
        categories: keepCustom ? [...data.packing.categories, custom] : data.packing.categories,
        packed: keepCustom ? (packing.packed || []).filter((id) => custom.items.some((it) => it.id === id)) : [],
      });
      toast.success('Your packing list is ready.');
    } catch (err) {
      setCreateError(err.message);
    } finally {
      setCreating(false);
    }
  };

  // ---------- Screens before the list is ready ----------
  if (status === 'invalid') {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-serif text-3xl text-primary">No trip selected</h1>
        <p className="text-on-surface-variant">Open a saved trip and choose its packing checklist.</p>
        <button onClick={() => navigate('/dashboard')} className="press bg-primary text-white px-6 py-3 rounded-xl font-semibold">
          Go to My Trips
        </button>
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-5 px-6 text-center">
        <span className="float material-symbols-outlined text-5xl text-primary">luggage</span>
        <p className="text-on-surface-variant">Loading your checklist...</p>
        <div className="skeleton w-40 h-1.5"></div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="pop-in material-symbols-outlined text-5xl text-primary">error</span>
        <h1 className="font-serif text-3xl text-primary">We hit a snag</h1>
        <p className="text-on-surface-variant max-w-xs">{loadError}</p>
        <div className="flex gap-3 mt-2">
          <button onClick={() => navigate('/dashboard')} className="press px-5 py-3 rounded-xl border border-outline-variant font-semibold bg-white">
            My Trips
          </button>
          <button
            onClick={() => { setStatus('loading'); window.location.reload(); }}
            className="press px-5 py-3 rounded-xl bg-primary text-white font-semibold"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  // ---------- The page (status === 'ready') ----------
  const cityName = trip.destination.split(',')[0];
  const categories = packing?.categories || [];
  const allItems = categories.flatMap((c) => c.items);
  const packedIds = new Set(packing?.packed || []);
  const packedCount = allItems.filter((i) => packedIds.has(i.id)).length;
  const percent = allItems.length ? Math.round((packedCount / allItems.length) * 100) : 0;

  // A short line about the weather the list is based on
  const realDays = (trip.plan || []).filter((d) => d.weather && d.weather.source !== 'none' && d.weather.temp != null);
  const weatherLine = realDays.length
    ? `Based on ${Math.min(...realDays.map((d) => d.weather.tempMin ?? d.weather.temp))}°C to ${Math.max(...realDays.map((d) => d.weather.tempMax ?? d.weather.temp))}°C weather`
    : 'Weather is not available, so the list will be general';

  const toggle = (id) => {
    const next = packedIds.has(id) ? packing.packed.filter((p) => p !== id) : [...packing.packed, id];
    change({ ...packing, packed: next });
  };

  const markAllPacked = () => change({ ...packing, packed: allItems.map((i) => i.id) });

  const addItem = () => {
    const label = newItem.trim().slice(0, 60);
    if (!label) return;
    if (allItems.length >= MAX_ITEMS) {
      setAddError('Your list is full. Remove an item before adding a new one.');
      return;
    }
    setAddError('');
    const item = { id: `c-${Date.now()}`, label, qty: 1, custom: true };
    const exists = categories.some((c) => c.name === CUSTOM_CATEGORY);
    const next = exists
      ? categories.map((c) => (c.name === CUSTOM_CATEGORY ? { ...c, items: [...c.items, item] } : c))
      : [...categories, { name: CUSTOM_CATEGORY, items: [item] }];
    change({ ...packing, categories: next });
    setNewItem('');
  };

  const removeItem = (id) => {
    const next = categories
      .map((c) => ({ ...c, items: c.items.filter((i) => i.id !== id) }))
      .filter((c) => c.items.length > 0);
    change({ categories: next, packed: packing.packed.filter((p) => p !== id) });
  };

  return (
    <div className="min-h-screen bg-background pb-32">
      <div className="max-w-md mx-auto">
        {/* Header */}
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm flex items-center justify-between px-5 py-3 border-b border-outline-variant/30">
          <button onClick={goBack} aria-label="Back" className="press">
            <span className="material-symbols-outlined text-on-surface">arrow_back</span>
          </button>
          <h1 className="font-serif italic text-2xl text-primary">Wanderly</h1>
          <span className="material-symbols-outlined text-on-surface-variant">luggage</span>
        </header>

        {/* Title */}
        <section className="px-5 mt-5">
          <span className="fade-up inline-block bg-secondary/15 text-secondary text-[11px] font-bold uppercase tracking-wide px-3 py-1 rounded-full" style={{ '--i': 0 }}>
            Field Dispatch • Essential Preparations
          </span>
          <h2 className="fade-up font-serif text-4xl font-semibold text-on-surface mt-3" style={{ '--i': 1 }}>Packing Checklist</h2>
          <p className="fade-up text-on-surface-variant mt-1" style={{ '--i': 2 }}>
            {trip.days} {trip.days === 1 ? 'Day' : 'Days'} in {cityName}
          </p>
          {packing && (
            <p className="text-xs mt-2 h-4">
              {saveState === 'saving' && <span className="text-on-surface-variant">Saving...</span>}
              {saveState === 'saved' && <span className="pop-in inline-block text-secondary">All changes saved</span>}
              {saveState === 'error' && (
                <span className="text-red-700">
                  Could not save your changes.{' '}
                  <button onClick={retrySave} className="underline font-semibold">Retry</button>
                </span>
              )}
            </p>
          )}
        </section>

        {/* No list yet */}
        {!packing && (
          <section className="pop-in mx-5 mt-5 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-5 text-center shadow-sm">
            <span className="float material-symbols-outlined text-5xl text-primary/70">luggage</span>
            <h3 className="font-serif text-xl font-semibold text-on-surface mt-2">Create your packing list</h3>
            <p className="text-sm text-on-surface-variant mt-1">
              We will suggest what to carry for {cityName} using your trip style and the weather.
            </p>
            <p className="text-xs text-secondary mt-2">{weatherLine}</p>

            {createError && (
              <div className="pop-in flex items-start gap-2 mt-4 bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-sm text-left">
                <span className="material-symbols-outlined text-lg">error</span>
                <span>{createError}</span>
              </div>
            )}

            <button
              onClick={createList}
              disabled={creating}
              className="press w-full mt-4 bg-primary text-white py-3 rounded-xl font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60"
            >
              {creating ? (
                <>
                  <span className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                  Creating your list...
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-lg">auto_awesome</span>
                  Create packing list
                </>
              )}
            </button>

            {creating && (
              <div className="mt-4 space-y-2">
                <div className="skeleton h-10 w-full"></div>
                <div className="skeleton h-10 w-full"></div>
                <div className="skeleton h-10 w-4/5"></div>
              </div>
            )}
          </section>
        )}

        {/* The list */}
        {packing && (
          <>
            {/* Readiness */}
            <section className="fade-up mx-5 mt-5 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm" style={{ '--i': 0 }}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Luggage Readiness</p>
                  <p className="font-serif text-2xl font-semibold text-on-surface mt-1">
                    {packedCount} of {allItems.length}{' '}
                    <span className="text-base font-normal text-on-surface-variant">items stowed</span>
                  </p>
                </div>
                {/* The ring fills as you pack. Its key changes at 100%, so it celebrates once. */}
                <div key={percent === 100 ? 'done' : 'going'} className={`relative w-16 h-16 ${percent === 100 ? 'celebrate' : ''}`}>
                  <svg viewBox="0 0 36 36" className="w-16 h-16 -rotate-90">
                    <circle cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3" className="stroke-primary/20" />
                    <circle
                      cx="18"
                      cy="18"
                      r="15.9155"
                      fill="none"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={`${percent} 100`}
                      className="stroke-primary transition-all duration-500 ease-out"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-serif text-base font-semibold text-primary leading-none">{percent}%</span>
                    <span className="text-[8px] font-bold uppercase text-on-surface-variant">Ready</span>
                  </div>
                </div>
              </div>
              <div className="h-2 bg-surface-container-high rounded-full mt-3 overflow-hidden">
                <div className="h-full bg-primary rounded-full transition-all duration-500 ease-out" style={{ width: `${percent}%` }}></div>
              </div>
              {percent === 100 && (
                <p className="pop-in text-sm font-semibold text-secondary mt-3">All packed. Have a wonderful journey!</p>
              )}
            </section>

            {/* Info note */}
            <div className="fade-up mx-5 mt-4 flex gap-3 bg-surface-container border border-outline-variant/40 rounded-2xl p-3" style={{ '--i': 1 }}>
              <span className="material-symbols-outlined text-primary">info</span>
              <p className="text-xs text-on-surface-variant">
                {weatherLine}. This list is AI-generated, so please double-check essentials like documents and any personal medicines yourself.
              </p>
            </div>

            {/* Add custom item */}
            <div className="fade-up mx-5 mt-4 flex gap-2" style={{ '--i': 2 }}>
              <input
                type="text"
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addItem()}
                maxLength={60}
                placeholder="Add your own item..."
                className="flex-1 px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-lowest outline-none focus:border-primary text-sm"
              />
              <button onClick={addItem} aria-label="Add item" className="press px-4 rounded-xl bg-primary text-white font-semibold flex items-center">
                <span className="material-symbols-outlined">add</span>
              </button>
            </div>
            {addError && <p className="mx-5 mt-2 text-xs font-semibold text-red-700">{addError}</p>}

            {/* Categories */}
            <section className="px-5 mt-5 space-y-4">
              {categories.map((cat, ci) => {
                const catPacked = cat.items.filter((i) => packedIds.has(i.id)).length;
                const shown = onlyUnpacked ? cat.items.filter((i) => !packedIds.has(i.id)) : cat.items;
                const isClosed = closed[cat.name];

                // When the filter is on, hide a category that is fully packed
                if (onlyUnpacked && shown.length === 0) return null;

                return (
                  <div
                    key={cat.name}
                    className="fade-up bg-surface-container-lowest border border-outline-variant/40 rounded-2xl shadow-sm overflow-hidden"
                    style={{ '--i': Math.min(ci + 3, 9) }}
                  >
                    <button
                      onClick={() => setClosed({ ...closed, [cat.name]: !isClosed })}
                      className="w-full flex items-center justify-between px-4 py-3 text-left border-l-4 border-l-primary"
                    >
                      <h3 className="font-serif text-lg font-semibold text-on-surface">{cat.name}</h3>
                      <span className="flex items-center gap-2">
                        <span className="text-xs font-bold text-primary bg-surface-container-high px-2 py-0.5 rounded-full">
                          {catPacked}/{cat.items.length}
                        </span>
                        <span
                          className={`material-symbols-outlined text-on-surface-variant transition-transform duration-300 motion-reduce:transition-none ${
                            isClosed ? '' : 'rotate-180'
                          }`}
                        >
                          expand_more
                        </span>
                      </span>
                    </button>

                    {/* The list opens and closes smoothly (a grid row that grows from 0 to its own height) */}
                    <div
                      className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${
                        isClosed ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <ul className="px-4 pb-3 divide-y divide-outline-variant/30">
                          {shown.map((item) => {
                            const done = packedIds.has(item.id);
                            return (
                              <li key={item.id} className="flex items-center gap-3 py-3">
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={done}
                                  aria-label={`${item.label}, ${done ? 'packed' : 'not packed'}`}
                                  onClick={() => toggle(item.id)}
                                  className={`press shrink-0 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-colors duration-200 ${
                                    done ? 'bg-primary border-primary' : 'border-outline-variant bg-surface-container-lowest'
                                  }`}
                                >
                                  <span
                                    className={`material-symbols-outlined text-base text-white transition-transform duration-200 ${
                                      done ? 'scale-100' : 'scale-0'
                                    }`}
                                  >
                                    check
                                  </span>
                                </button>
                                <p
                                  className={`flex-1 min-w-0 font-medium transition-colors duration-200 ${
                                    done ? 'line-through text-on-surface-variant' : 'text-on-surface'
                                  }`}
                                >
                                  {item.label}
                                  {item.qty > 1 && <span className="text-on-surface-variant font-normal"> ×{item.qty}</span>}
                                </p>
                                {item.custom && (
                                  <button onClick={() => removeItem(item.id)} aria-label="Remove item" className="press">
                                    <span className="material-symbols-outlined text-on-surface-variant text-xl">close</span>
                                  </button>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  </div>
                );
              })}

              {onlyUnpacked && allItems.every((i) => packedIds.has(i.id)) && (
                <p className="pop-in text-center text-sm text-on-surface-variant py-6">Everything is packed!</p>
              )}
            </section>

            {/* Create again */}
            <div className="px-5 mt-5">
              {createError && <p className="text-xs font-semibold text-red-700 mb-2">{createError}</p>}
              <button
                onClick={createList}
                disabled={creating}
                className="press text-sm font-semibold text-primary underline disabled:opacity-60"
              >
                {creating ? 'Creating a new list...' : 'Create a new list with AI'}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Sticky bottom bar (only when a list exists) */}
      {packing && (
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-surface-container-lowest border-t border-outline-variant/40 px-5 py-3 flex gap-3 z-30">
          <button
            onClick={() => setOnlyUnpacked(!onlyUnpacked)}
            className={`press px-4 py-3 rounded-xl border font-semibold flex items-center gap-1 ${
              onlyUnpacked ? 'border-primary bg-primary/10 text-primary' : 'border-outline-variant bg-white text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-lg">filter_list</span>
            {onlyUnpacked ? 'Show All' : 'Unpacked'}
          </button>
          <button
            onClick={markAllPacked}
            className="press flex-1 bg-primary text-white py-3 rounded-xl font-semibold flex items-center justify-center gap-2 hover:opacity-90"
          >
            <span className="material-symbols-outlined text-lg">done_all</span>
            Mark Remaining as Packed
          </button>
        </div>
      )}
    </div>
  );
}