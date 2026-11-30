// The animated background beside the app on big screens (hidden on phones, see backdrop.css).
// It is only decoration, so it is hidden from screen readers and ignores the mouse.

// left is a percentage of the screen width. The icons rise from the bottom at different speeds.
const ICONS = [
  { icon: 'flight', left: 5, size: 36, dur: 34, delay: -6, sway: 26, y: 12, color: 'rgba(153,65,28,0.32)' },
  { icon: 'luggage', left: 12, size: 30, dur: 40, delay: -22, sway: -22, y: 38, color: 'rgba(84,99,76,0.34)' },
  { icon: 'photo_camera', left: 19, size: 28, dur: 30, delay: -14, sway: 30, y: 62, color: 'rgba(121,84,43,0.32)' },
  { icon: 'explore', left: 24, size: 34, dur: 44, delay: -30, sway: -28, y: 84, color: 'rgba(153,65,28,0.3)' },
  { icon: 'hiking', left: 8, size: 30, dur: 38, delay: -34, sway: 20, y: 75, color: 'rgba(84,99,76,0.32)' },
  { icon: 'beach_access', left: 16, size: 32, dur: 36, delay: -2, sway: -18, y: 25, color: 'rgba(121,84,43,0.3)' },
  { icon: 'map', left: 21, size: 28, dur: 42, delay: -18, sway: 24, y: 50, color: 'rgba(153,65,28,0.28)' },

  { icon: 'temple_buddhist', left: 77, size: 34, dur: 38, delay: -10, sway: -26, y: 18, color: 'rgba(121,84,43,0.32)' },
  { icon: 'local_cafe', left: 83, size: 28, dur: 32, delay: -26, sway: 22, y: 44, color: 'rgba(153,65,28,0.3)' },
  { icon: 'landscape', left: 89, size: 36, dur: 46, delay: -4, sway: -30, y: 70, color: 'rgba(84,99,76,0.34)' },
  { icon: 'directions_boat', left: 94, size: 30, dur: 35, delay: -20, sway: 18, y: 30, color: 'rgba(153,65,28,0.3)' },
  { icon: 'camping', left: 80, size: 30, dur: 41, delay: -36, sway: 26, y: 86, color: 'rgba(121,84,43,0.3)' },
  { icon: 'pin_drop', left: 91, size: 32, dur: 33, delay: -12, sway: -20, y: 56, color: 'rgba(84,99,76,0.32)' },
  { icon: 'wb_sunny', left: 86, size: 34, dur: 48, delay: -28, sway: 22, y: 8, color: 'rgba(212,165,116,0.5)' },
];

const FEATURES = [
  { icon: 'partly_cloudy_day', label: 'Real weather forecasts' },
  { icon: 'hotel', label: 'Stays found on the web' },
  { icon: 'luggage', label: 'Packing lists for your trip' },
  { icon: 'edit_note', label: 'A journal for your memories' },
  { icon: 'picture_as_pdf', label: 'Download your plan as PDF' },
];

export default function Backdrop() {
  return (
    <div className="app-backdrop" aria-hidden="true">
      {/* Soft glows */}
      <div
        className="bd-blob"
        style={{
          width: 560, height: 560, left: '-6%', top: '-12%',
          background: 'radial-gradient(circle, rgba(153,65,28,0.2) 0%, transparent 68%)',
        }}
      ></div>
      <div
        className="bd-blob"
        style={{
          width: 640, height: 640, right: '-8%', bottom: '-18%', animationDelay: '-8s',
          background: 'radial-gradient(circle, rgba(84,99,76,0.22) 0%, transparent 68%)',
        }}
      ></div>
      <div
        className="bd-blob"
        style={{
          width: 420, height: 420, right: '10%', top: '4%', animationDelay: '-14s',
          background: 'radial-gradient(circle, rgba(212,165,116,0.3) 0%, transparent 68%)',
        }}
      ></div>

      {/* Dotted routes on both sides */}
      <svg className="bd-route" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M 6 105 C 28 85, -4 65, 16 45 S 24 15, 10 -5" />
        <path d="M 94 105 C 72 85, 104 65, 84 45 S 76 15, 90 -5" style={{ animationDirection: 'reverse' }} />
      </svg>

      {/* Icons that float upward */}
      {ICONS.map((it) => (
        <span
          key={`${it.icon}-${it.left}`}
          className="bd-icon material-symbols-outlined"
          style={{
            left: `${it.left}%`,
            fontSize: it.size,
            color: it.color,
            animationDuration: `${it.dur}s`,
            animationDelay: `${it.delay}s`,
            '--sway': `${it.sway}px`,
            '--y': `${it.y}%`,
          }}
        >
          {it.icon}
        </span>
      ))}

      {/* Text on the left side of very wide screens */}
      <div className="bd-caption">
        <p className="fade-up text-[11px] font-bold uppercase tracking-widest text-primary">Student project</p>
        <h2 className="fade-up font-serif italic text-6xl text-primary mt-3" style={{ '--i': 1 }}>Wanderly</h2>
        <p className="fade-up text-on-surface-variant text-lg mt-4 max-w-xs" style={{ '--i': 2 }}>
          Plan trips with real weather, real places and your own memories.
        </p>
        <ul className="mt-6 space-y-3">
          {FEATURES.map((f, i) => (
            <li
              key={f.label}
              className="fade-up flex items-center gap-3 text-on-surface-variant"
              style={{ '--i': i + 3 }}
            >
              <span className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="material-symbols-outlined text-primary text-xl">{f.icon}</span>
              </span>
              {f.label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}