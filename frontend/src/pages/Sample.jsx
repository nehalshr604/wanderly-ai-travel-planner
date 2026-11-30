import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CountUp from '../components/CountUp';
import Reveal from '../components/Reveal';
import { SAMPLE_TRIP } from '../data/sampleTrip';

const COLORS = { Stay: '#99411c', Food: '#54634c', Transport: '#d4a574', Activities: '#79542b' };
const formatINR = (n) => '₹' + n.toLocaleString('en-IN');

// A public page: it shows a hand-written example trip, with no account and no AI needed
export default function Sample() {
  const navigate = useNavigate();
  const trip = SAMPLE_TRIP;
  const [selected, setSelected] = useState(0);
  const day = trip.plan[selected];

  const totals = { Stay: 0, Food: 0, Transport: 0, Activities: 0 };
  trip.plan.forEach((d) => {
    totals.Stay += d.stay;
    d.items.forEach((it) => { totals[it.category] += it.cost; });
  });
  const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0);
  const dayTotal = day.stay + day.items.reduce((s, i) => s + i.cost, 0);

  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="max-w-md mx-auto">
        {/* Header */}
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm flex items-center justify-between px-5 py-3 border-b border-outline-variant/30">
          <button onClick={() => navigate('/')} aria-label="Back to home" className="press">
            <span className="material-symbols-outlined text-on-surface">arrow_back</span>
          </button>
          <h1 className="font-serif italic text-2xl text-primary">Wanderly</h1>
          <span className="w-6"></span>
        </header>

        {/* Summary */}
        <section className="px-5 mt-5">
          <span className="fade-up inline-block bg-tertiary/15 text-tertiary text-[11px] font-bold uppercase tracking-wide px-3 py-1 rounded-full">
            ● Sample trip
          </span>
          <h2 className="fade-up font-serif text-3xl font-semibold text-on-surface mt-3 leading-tight" style={{ '--i': 1 }}>
            {trip.days} Days in {trip.destination}
          </h2>
          <p className="fade-up text-sm text-on-surface-variant mt-2" style={{ '--i': 2 }}>
            This example was written by hand to show what a Wanderly itinerary looks like. When you plan your own trip, the AI builds it for you, with a real weather forecast, stays found on the web, a packing list and a PDF.
          </p>
          <div className="flex flex-wrap gap-2 mt-3">
            {trip.vibes.map((v) => (
              <span key={v} className="text-xs font-medium px-3 py-1 rounded-full bg-surface-container-high text-on-surface-variant">{v}</span>
            ))}
          </div>

          <div className="fade-up grid grid-cols-2 gap-2 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-3 text-center" style={{ '--i': 3 }}>
            <div className="border-r border-outline-variant/50">
              <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">Est. Budget</p>
              <p className="font-serif text-lg text-primary font-semibold">
                <CountUp value={grandTotal} format={formatINR} />
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">Per Day</p>
              <p className="font-serif text-lg text-on-surface font-semibold">{formatINR(trip.budgetPerDay)}</p>
            </div>
          </div>
          <p className="text-[11px] text-on-surface-variant mt-2">Costs are rough estimates. Please verify prices before booking.</p>
        </section>

        {/* Day tabs */}
        <section className="mt-6">
          <div className="flex gap-2 overflow-x-auto px-5 pb-2">
            {trip.plan.map((d, i) => (
              <button
                key={d.day}
                onClick={() => setSelected(i)}
                className={`press shrink-0 px-5 py-2 rounded-full border text-sm font-semibold transition-colors ${
                  i === selected
                    ? 'border-primary bg-primary text-white'
                    : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant'
                }`}
              >
                Day {d.day}
              </button>
            ))}
          </div>
        </section>

        {/* The day */}
        <section className="px-5 mt-4">
          <div key={selected}>
            <div className="fade-up flex items-end justify-between mb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-primary">Day {day.day}</p>
                <h3 className="font-serif text-2xl text-on-surface font-semibold">{day.title}</h3>
              </div>
              <span className="text-xs font-bold text-primary bg-surface-container-high px-3 py-1 rounded-full">
                <CountUp value={dayTotal} format={formatINR} duration={600} />
              </span>
            </div>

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

              <div className="fade-up relative bg-surface-container border border-outline-variant/40 rounded-xl p-4" style={{ '--i': day.items.length + 1 }}>
                <span className="absolute -left-[27px] top-5 w-3 h-3 rounded-full bg-secondary ring-4 ring-background"></span>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-secondary">Overnight Stay</span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-on-surface-variant">{formatINR(day.stay)}</span>
                </div>
                <p className="text-sm text-on-surface-variant mt-1">Estimated cost for one night's stay.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Budget */}
        <Reveal as="section" className="mx-5 mt-8 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
          <h3 className="font-serif text-xl font-semibold text-on-surface">Budget Breakdown</h3>
          <div className="mt-3 space-y-3">
            {Object.entries(totals).map(([name, value], i) => {
              const percent = grandTotal ? Math.round((value / grandTotal) * 100) : 0;
              return (
                <div key={name}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-on-surface-variant">
                      <span className="w-3 h-3 rounded-full" style={{ background: COLORS[name] }}></span>
                      {name}
                    </span>
                    <span className="font-semibold text-on-surface">
                      {formatINR(value)} <span className="text-xs font-normal text-on-surface-variant">({percent}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 mt-1.5 rounded-full bg-surface-container-high overflow-hidden">
                    <div className="grow-x h-full rounded-full" style={{ width: `${percent}%`, background: COLORS[name], '--i': i }}></div>
                  </div>
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>

      {/* Bottom bar */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-surface-container-lowest border-t border-outline-variant/40 px-5 py-3 flex gap-3 z-30">
        <button
          onClick={() => navigate('/')}
          className="press px-5 py-3 rounded-xl border border-outline-variant font-semibold bg-white"
        >
          Home
        </button>
        <button
          onClick={() => navigate('/planner')}
          className="press sheen flex-1 bg-primary text-white py-3 rounded-xl font-semibold flex items-center justify-center gap-2 hover:opacity-90"
        >
          Plan my own trip
          <span className="material-symbols-outlined text-lg">arrow_forward</span>
        </button>
      </div>
    </div>
  );
}