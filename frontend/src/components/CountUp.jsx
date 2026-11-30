import { useState, useEffect, useRef } from 'react';

// Shows a number that counts up (or down) to its value.
// On the first render it starts from 0, later it moves from what is on screen to the new value.
export default function CountUp({ value, format = (n) => n.toLocaleString('en-IN'), duration = 800 }) {
  const [shown, setShown] = useState(0);
  const current = useRef(0); // the number that is on screen right now

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || current.current === value) {
      current.current = value;
      setShown(value);
      return;
    }

    const startValue = current.current;
    const startTime = performance.now();
    let frame;

    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3); // starts fast, ends slow
      const next = Math.round(startValue + (value - startValue) * eased);
      current.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return <>{format(shown)}</>;
}