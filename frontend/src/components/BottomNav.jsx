import { useNavigate, useLocation } from 'react-router-dom';

const ITEMS = [
  { label: 'Trips', icon: 'map', path: '/dashboard' },
  { label: 'Plan', icon: 'explore', path: '/planner' },
  { label: 'Journal', icon: 'auto_stories', path: '/journal' },
];

// `active` prop decides which tab is highlighted
export default function BottomNav({ active }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Pressing the tab of the page you are already on scrolls back to the top
  const go = (path) => {
    if (path === pathname) window.scrollTo({ top: 0, behavior: 'smooth' });
    else navigate(path);
  };

  return (
    <nav className="print:hidden fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-surface-container-lowest border-t border-outline-variant/40 flex justify-around py-2 z-30">
      {ITEMS.map((item) => {
        const isActive = item.label === active;
        return (
          <button
            key={item.label}
            onClick={() => go(item.path)}
            className={`press flex flex-col items-center text-xs gap-0.5 ${
              isActive ? 'text-primary font-bold' : 'text-on-surface-variant'
            }`}
          >
            <span
              className={`px-4 py-1 rounded-full transition-colors duration-200 ${
                isActive ? 'bg-primary/10' : 'bg-transparent'
              }`}
            >
              <span className="material-symbols-outlined text-xl block">{item.icon}</span>
            </span>
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}