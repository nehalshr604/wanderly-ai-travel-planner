// The theme: 'light', 'dark' or 'system' (follow the device). It is saved on this device only.
const KEY = 'wanderly_theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function getThemePref() {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

const resolve = (pref) => (pref === 'system' ? (media.matches ? 'dark' : 'light') : pref);

// What is on screen right now: 'light' or 'dark'
export const getResolvedTheme = () => resolve(getThemePref());

// Puts the theme on the page. Returns 'light' or 'dark'.
export function applyTheme(pref = getThemePref(), { animate = false } = {}) {
  const root = document.documentElement;
  const mode = resolve(pref);

  if (animate && !reducedMotion.matches) {
    root.classList.add('theme-fade');
    setTimeout(() => root.classList.remove('theme-fade'), 450);
  }
  root.classList.toggle('dark', mode === 'dark');

  // The color of the browser bar on phones
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', mode === 'dark' ? '#1a1411' : '#fff8f5');
  return mode;
}

// Called when the user picks a theme in Settings
export function setThemePref(pref) {
  try {
    if (pref === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch {
    // if saving is not possible, the theme still changes for this visit
  }
  return applyTheme(pref, { animate: true });
}

// Tells you when the device changes between light and dark. Returns a function that stops listening.
export function onSystemThemeChange(callback) {
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

// While the preference is 'system', follow the device live
media.addEventListener('change', () => {
  if (getThemePref() === 'system') applyTheme('system', { animate: true });
});

// Apply the saved theme as soon as this file is loaded
applyTheme();