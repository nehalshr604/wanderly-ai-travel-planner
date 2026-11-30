import { useState, useEffect, useRef } from 'react';
import './crowd.css';

// A row of cute little travelers. When the count goes up, new ones jump in.
// When it goes down, the last ones spin away before they are removed.

const SKIN = ['#f3c9a5', '#e7b48a', '#c98b5f', '#a8683f', '#f6d3b6', '#8d5a3a'];
const SHIRT = ['#99411c', '#54634c', '#d4a574', '#79542b', '#b85932', '#6f8a63', '#c98a8a', '#7d8fa8'];
const HAIR = ['#2b1d14', '#4a3022', '#1f1f1f', '#7a4b2a', '#c9a05a'];

function Person({ id }) {
  const skin = SKIN[id % SKIN.length];
  const shirt = SHIRT[(id * 3 + 1) % SHIRT.length];
  const hair = HAIR[(id * 2 + 1) % HAIR.length];
  const style = id % 3; // 0 short hair, 1 long hair, 2 a bun

  return (
    <svg viewBox="0 0 40 52" className="w-9 h-12" aria-hidden="true">
      {/* body and neck */}
      <path d="M6 52 C6 38 12 33 20 33 C28 33 34 38 34 52 Z" fill={shirt} />
      <rect x="17" y="28" width="6" height="7" rx="3" fill={skin} />

      {/* long hair goes behind the head */}
      {style === 1 && (
        <path d="M9 18 C9 6 31 6 31 18 L31 30 C31 33 27 33 27 30 L27 18 L13 18 L13 30 C13 33 9 33 9 30 Z" fill={hair} />
      )}
      {style === 2 && <circle cx="20" cy="7.5" r="4" fill={hair} />}

      {/* head */}
      <circle cx="20" cy="19" r="10" fill={skin} />

      {/* hair on top */}
      {style === 0 && <path d="M10 18 C10 6 30 6 30 18 C26 13 14 13 10 18 Z" fill={hair} />}
      {style === 1 && <path d="M10 17 C11 8 29 8 30 17 C25 13 15 13 10 17 Z" fill={hair} />}
      {style === 2 && <path d="M10.5 16 C11 9 29 9 29.5 16 C26 12 22 11 20 11 C18 11 14 12 10.5 16 Z" fill={hair} />}

      {/* face */}
      <circle cx="16.5" cy="20" r="1.3" fill="#2b1d14" />
      <circle cx="23.5" cy="20" r="1.3" fill="#2b1d14" />
      <path d="M16.5 24 Q20 27.5 23.5 24" stroke="#2b1d14" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <circle cx="14.5" cy="23" r="1.6" fill="#f28c8c" opacity="0.45" />
      <circle cx="25.5" cy="23" r="1.6" fill="#f28c8c" opacity="0.45" />
    </svg>
  );
}

export default function Crowd({ count }) {
  const [people, setPeople] = useState(() =>
    Array.from({ length: count }, (_, i) => ({ id: i, leaving: false, first: true }))
  );
  const nextId = useRef(count);

  // When the count changes: add new travelers, or mark the last ones as leaving
  useEffect(() => {
    setPeople((prev) => {
      const alive = prev.filter((p) => !p.leaving);
      if (alive.length === count) return prev;

      if (alive.length < count) {
        const added = Array.from({ length: count - alive.length }, () => ({
          id: nextId.current++,
          leaving: false,
          first: false,
        }));
        return [...prev, ...added];
      }

      const going = new Set(alive.slice(count).map((p) => p.id));
      return prev.map((p) => (going.has(p.id) ? { ...p, leaving: true } : p));
    });
  }, [count]);

  // Remove the ones that have finished leaving
  useEffect(() => {
    if (!people.some((p) => p.leaving)) return undefined;
    const timer = setTimeout(() => setPeople((prev) => prev.filter((p) => !p.leaving)), 260);
    return () => clearTimeout(timer);
  }, [people]);

  return (
    <div
      role="img"
      aria-label={`${count} ${count === 1 ? 'traveler' : 'travelers'}`}
      className="flex flex-wrap items-end justify-center min-h-[3.5rem]"
    >
      {people.map((p, i) => (
        <div
          key={p.id}
          className={`${p.leaving ? 'crowd-out' : 'crowd-in'} -mx-0.5`}
          style={p.first && !p.leaving ? { animationDelay: `${i * 70}ms` } : undefined}
        >
          <div className="crowd-bob" style={{ '--n': i }}>
            <Person id={p.id} />
          </div>
        </div>
      ))}
    </div>
  );
}