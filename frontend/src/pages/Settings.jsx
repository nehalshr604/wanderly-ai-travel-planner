import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import BottomNav from '../components/BottomNav';
import Reveal from '../components/Reveal';
import Avatar, { AVATARS } from '../components/Avatar';
import GoogleButton, { googleEnabled } from '../components/GoogleButton';
import { useConfirm, useToast } from '../components/Dialogs';
import { apiRequest, saveSession, updateStoredUser, getStoredUser, logout } from '../utils/api';
import { getThemePref, getResolvedTheme, setThemePref, onSystemThemeChange } from '../utils/theme';

const CREDITS = [
  { name: 'Open-Meteo', use: 'weather forecasts', url: 'https://open-meteo.com/' },
  { name: 'Tavily', use: 'web search for places to stay', url: 'https://tavily.com/' },
  { name: 'Google Gemini', use: 'itinerary and packing suggestions', url: 'https://ai.google.dev/' },
  { name: 'Unsplash', use: 'photos on the home page', url: 'https://unsplash.com/' },
];

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: 'light_mode' },
  { value: 'dark', label: 'Dark', icon: 'dark_mode' },
  { value: 'system', label: 'System', icon: 'brightness_auto' },
];

// A tiny picture of the app in one theme. These colors are fixed, so each card always shows its own theme.
const PREVIEW = {
  light: { bg: '#fff8f5', card: '#ffffff', line: '#dcc1b7', bar: '#99411c' },
  dark: { bg: '#1a1411', card: '#251d19', line: '#54433b', bar: '#cc6339' },
};

function MiniApp({ mode, style }) {
  const c = PREVIEW[mode];
  return (
    <div className="absolute inset-0 p-2" style={{ background: c.bg, ...style }}>
      <div className="h-2 w-8 rounded-full" style={{ background: c.bar }}></div>
      <div className="mt-1.5 h-5 rounded" style={{ background: c.card, border: `1px solid ${c.line}` }}></div>
      <div className="mt-1 h-2 w-12 rounded-full" style={{ background: c.line }}></div>
    </div>
  );
}

function ThemePreview({ mode }) {
  return (
    <div className="relative h-16 rounded-lg overflow-hidden border border-outline-variant/60">
      {mode === 'system' ? (
        <>
          <MiniApp mode="light" />
          {/* The dark half is cut diagonally, to show that the device decides */}
          <MiniApp mode="dark" style={{ clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' }} />
        </>
      ) : (
        <MiniApp mode={mode} />
      )}
    </div>
  );
}

// A small coloured message under a form
function Message({ type, children }) {
  if (!children) return null;
  const good = type === 'success';
  return (
    <div
      key={String(children)}
      className={`${good ? 'pop-in bg-secondary/10 border-secondary/30 text-secondary' : 'shake bg-red-50 border-red-200 text-red-700'} flex items-start gap-2 mt-3 border rounded-xl px-3 py-2 text-sm`}
    >
      <span className="material-symbols-outlined text-lg">{good ? 'check_circle' : 'error'}</span>
      <span>{children}</span>
    </div>
  );
}

export default function Settings() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const stored = getStoredUser();

  const [user, setUser] = useState({
    name: stored.name || '',
    email: stored.email || '',
    avatar: stored.avatar || null,
    createdAt: null,
  });
  const [loadError, setLoadError] = useState('');

  // Theme
  const [themePref, setThemePrefState] = useState(getThemePref);
  const [resolved, setResolved] = useState(getResolvedTheme);

  // Avatar
  const [avatarSaving, setAvatarSaving] = useState(false);

  // Name
  const [name, setName] = useState(stored.name || '');
  const [nameSaving, setNameSaving] = useState(false);
  const [nameMsg, setNameMsg] = useState({ type: '', text: '' });

  // Password
  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [showPw, setShowPw] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState({ type: '', text: '' });

  // Delete account
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePw, setDeletePw] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // An account made with Google has no password
  const noPassword = user.hasPassword === false;

  // ---------- Load the account ----------
  useEffect(() => {
    let cancelled = false;
    apiRequest('/auth/me')
      .then((data) => {
        if (cancelled) return;
        setUser(data.user);
        setName(data.user.name);
        updateStoredUser(data.user); // keeps the avatar in the headers up to date
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err.message);
        // The session ended (token expired or invalid), so go back to login
        if (!localStorage.getItem('wanderly_token')) navigate('/login');
      });
    return () => { cancelled = true; };
  }, [navigate]);

  // If the device switches between light and dark while "System" is chosen, keep the note up to date
  useEffect(() => onSystemThemeChange(() => setResolved(getResolvedTheme())), []);

  // The Escape key closes the delete sheet
  useEffect(() => {
    if (!deleteOpen) return;
    const onKey = (e) => e.key === 'Escape' && !deleting && setDeleteOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteOpen, deleting]);

  // ---------- Actions ----------
  const chooseTheme = (value) => {
    setThemePrefState(value);
    setResolved(setThemePref(value));
  };

  // Picks an avatar (or null for "show my initial"). It changes on screen at once, and goes back if saving fails.
  const chooseAvatar = async (id) => {
    const before = user.avatar || null;
    if (avatarSaving || id === before) return;
    setUser((u) => ({ ...u, avatar: id }));
    setAvatarSaving(true);
    try {
      const data = await apiRequest('/auth/me', { method: 'PATCH', body: { avatar: id } });
      setUser(data.user);
      updateStoredUser(data.user);
      toast.success(id ? 'Your avatar was updated.' : 'Your avatar now shows your initial.');
    } catch (err) {
      setUser((u) => ({ ...u, avatar: before }));
      toast.error(err.message);
    } finally {
      setAvatarSaving(false);
    }
  };

  const saveName = async (e) => {
    e.preventDefault();
    setNameMsg({ type: '', text: '' });
    if (!name.trim()) {
      setNameMsg({ type: 'error', text: 'Please enter your name.' });
      return;
    }
    setNameSaving(true);
    try {
      const data = await apiRequest('/auth/me', { method: 'PATCH', body: { name } });
      setUser(data.user);
      setName(data.user.name);
      updateStoredUser(data.user);
      setNameMsg({ type: 'success', text: 'Your name was updated.' });
    } catch (err) {
      setNameMsg({ type: 'error', text: err.message });
    } finally {
      setNameSaving(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setPwMsg({ type: '', text: '' });
    if (!pw.current) {
      setPwMsg({ type: 'error', text: 'Please enter your current password.' });
      return;
    }
    if (pw.next.length < 6) {
      setPwMsg({ type: 'error', text: 'Your new password must be at least 6 characters.' });
      return;
    }
    if (pw.next !== pw.again) {
      setPwMsg({ type: 'error', text: 'The two new passwords do not match.' });
      return;
    }
    setPwSaving(true);
    try {
      const data = await apiRequest('/auth/password', {
        method: 'PUT',
        body: { currentPassword: pw.current, newPassword: pw.next },
      });
      saveSession(data); // the old token stopped working, so keep the new one
      setPw({ current: '', next: '', again: '' });
      setPwMsg({ type: 'success', text: 'Your password was updated. Other devices will need to log in again.' });
    } catch (err) {
      setPwMsg({ type: 'error', text: err.message });
    } finally {
      setPwSaving(false);
    }
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: 'Log out of Wanderly?',
      message: 'You can log in again any time. Your trips and notes stay saved.',
      confirmText: 'Log out',
      icon: 'logout',
    });
    if (!ok) return;
    logout();
    navigate('/login');
    toast.info('You have been logged out.');
  };

  const openDelete = () => {
    setDeletePw('');
    setDeleteError('');
    setDeleteOpen(true);
  };

  // body is { password } for a password account, or { credential } (from Google) for a Google account
  const deleteAccount = async (body) => {
    setDeleting(true);
    setDeleteError('');
    try {
      await apiRequest('/auth/me', { method: 'DELETE', body });
      logout();
      navigate('/', { replace: true });
      toast.success('Your account and all its data were deleted.');
    } catch (err) {
      setDeleteError(err.message);
      setDeleting(false);
    }
  };

  const confirmDelete = (e) => {
    e.preventDefault();
    if (!deletePw) {
      setDeleteError('Please enter your password to confirm.');
      return;
    }
    deleteAccount({ password: deletePw });
  };

  const memberSince = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : null;
  const nameChanged = name.trim() !== user.name;

  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="max-w-md mx-auto">
        {/* Header */}
        <header className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm flex items-center justify-between px-5 py-3 border-b border-outline-variant/30">
          <button onClick={() => navigate('/dashboard')} aria-label="Back" className="press">
            <span className="material-symbols-outlined text-on-surface">arrow_back</span>
          </button>
          <h1 className="font-serif italic text-2xl text-primary">Wanderly</h1>
          <span className="w-6"></span>
        </header>

        {/* Title and profile */}
        <section className="px-5 mt-5 fade-up">
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            Account • Preferences
          </p>
          <h2 className="font-serif text-4xl font-semibold text-on-surface mt-2">Settings</h2>

          <div className="flex items-center gap-4 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
            <Avatar id={user.avatar} name={user.name} size={64} wave />
            <div className="min-w-0">
              <p className="font-serif text-xl font-semibold text-on-surface truncate">{user.name || 'Traveler'}</p>
              <p className="text-sm text-on-surface-variant truncate">{user.email}</p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                {memberSince && `Member since ${memberSince}`}
                {memberSince && user.google && ' • '}
                {user.google && 'Google account linked'}
              </p>
            </div>
          </div>
          {loadError && (
            <p className="text-xs font-semibold text-red-700 mt-2">{loadError}</p>
          )}
        </section>

        {/* Avatar */}
        <Reveal as="section" className="mx-5 mt-5 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
          <h3 className="font-serif text-xl font-semibold text-on-surface">Your avatar</h3>
          <p className="text-sm text-on-surface-variant mt-1">Pick a friend to wave at you. It shows on your pages.</p>

          <div role="radiogroup" aria-label="Avatar" className="grid grid-cols-4 gap-3 mt-4">
            {AVATARS.map((a) => {
              const active = user.avatar === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={a.name}
                  onClick={() => chooseAvatar(a.id)}
                  disabled={avatarSaving}
                  className={`avatar-tile press relative rounded-full p-1 transition-all duration-200 disabled:opacity-60 ${
                    active ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface-container-lowest' : 'hover:scale-105'
                  }`}
                >
                  <Avatar id={a.id} size={56} wave={active} className="w-full h-auto aspect-square" />
                  {active && (
                    <span className="pop-in absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center">
                      <span className="material-symbols-outlined text-sm">check</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => chooseAvatar(null)}
            disabled={avatarSaving || !user.avatar}
            className="press mt-4 text-sm font-semibold text-primary underline disabled:opacity-40 disabled:no-underline"
          >
            Use my initial instead
          </button>
        </Reveal>

        {/* Appearance */}
        <Reveal as="section" className="mx-5 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
          <h3 className="font-serif text-xl font-semibold text-on-surface">Appearance</h3>
          <p className="text-sm text-on-surface-variant mt-1">Choose how Wanderly looks. System follows your device setting.</p>

          <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2 mt-3">
            {THEME_OPTIONS.map((opt) => {
              const active = themePref === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => chooseTheme(opt.value)}
                  className={`press text-left rounded-xl border p-2 transition-all duration-200 ${
                    active
                      ? 'border-primary ring-2 ring-primary/30 bg-primary/5'
                      : 'border-outline-variant bg-surface-container-low hover:border-primary/50'
                  }`}
                >
                  <ThemePreview mode={opt.value} />
                  <span className="flex items-center justify-between mt-2">
                    <span className={`flex items-center gap-1 text-sm font-semibold ${active ? 'text-primary' : 'text-on-surface'}`}>
                      <span className="material-symbols-outlined text-base">{opt.icon}</span>
                      {opt.label}
                    </span>
                    {active && <span className="pop-in material-symbols-outlined text-base text-primary">check_circle</span>}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-on-surface-variant mt-3">
            {themePref === 'system' ? `Following your device: ${resolved} theme.` : `Using the ${resolved} theme.`} This choice is saved on this device only.
          </p>
        </Reveal>

        {/* Profile */}
        <Reveal as="section" className="mx-5 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
          <h3 className="font-serif text-xl font-semibold text-on-surface">Profile</h3>
          <form onSubmit={saveName} className="mt-3">
            <label className="block text-sm font-semibold text-on-surface">Your name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              className="w-full mt-1 px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-low outline-none focus:border-primary transition-colors"
            />
            <label className="block text-sm font-semibold text-on-surface mt-3">Email</label>
            <input
              type="email"
              value={user.email}
              readOnly
              className="w-full mt-1 px-4 py-3 rounded-xl border border-outline-variant bg-surface-container text-on-surface-variant outline-none"
            />
            <p className="text-[11px] text-on-surface-variant mt-1">Your email is your login and cannot be changed here.</p>

            <button
              type="submit"
              disabled={nameSaving || !nameChanged}
              className="press mt-4 bg-primary text-white font-semibold px-5 py-2.5 rounded-xl hover:opacity-90 disabled:opacity-50"
            >
              {nameSaving ? 'Saving...' : 'Save name'}
            </button>
            <Message type={nameMsg.type}>{nameMsg.text}</Message>
          </form>
        </Reveal>

        {/* Password (an account made with Google has none) */}
        <Reveal as="section" className="mx-5 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
          <h3 className="font-serif text-xl font-semibold text-on-surface">Password</h3>
          {noPassword ? (
            <p className="text-sm text-on-surface-variant mt-2 flex items-start gap-2">
              <span className="material-symbols-outlined text-primary text-lg">verified_user</span>
              You sign in with Google, so there is no password to manage here. Your Google account keeps you secure.
            </p>
          ) : (
            <form onSubmit={savePassword} className="mt-3 space-y-3">
              {[
                ['current', 'Current password'],
                ['next', 'New password'],
                ['again', 'New password again'],
              ].map(([key, label]) => (
                <div key={key}>
                  <label className="block text-sm font-semibold text-on-surface">{label}</label>
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={pw[key]}
                    onChange={(e) => setPw({ ...pw, [key]: e.target.value })}
                    maxLength={72}
                    autoComplete={key === 'current' ? 'current-password' : 'new-password'}
                    className="w-full mt-1 px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-low outline-none focus:border-primary transition-colors"
                  />
                </div>
              ))}
              <label className="flex items-center gap-2 text-sm text-on-surface-variant cursor-pointer">
                <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} className="accent-primary" />
                Show passwords
              </label>
              <button
                type="submit"
                disabled={pwSaving}
                className="press bg-primary text-white font-semibold px-5 py-2.5 rounded-xl hover:opacity-90 disabled:opacity-60"
              >
                {pwSaving ? 'Updating...' : 'Update password'}
              </button>
              <Message type={pwMsg.type}>{pwMsg.text}</Message>
            </form>
          )}
        </Reveal>

        {/* Session */}
        <Reveal as="section" className="mx-5 mt-4 bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm">
          <h3 className="font-serif text-xl font-semibold text-on-surface">Session</h3>
          <p className="text-sm text-on-surface-variant mt-1">Log out of Wanderly on this device.</p>
          <button
            onClick={handleLogout}
            className="press mt-3 flex items-center gap-2 border border-outline-variant bg-white font-semibold px-5 py-2.5 rounded-xl"
          >
            <span className="material-symbols-outlined text-lg">logout</span>
            Log out
          </button>
        </Reveal>

        {/* Delete account */}
        <Reveal as="section" className="mx-5 mt-4 bg-red-50/60 border border-red-200 rounded-2xl p-4">
          <h3 className="font-serif text-xl font-semibold text-red-800">Delete account</h3>
          <p className="text-sm text-red-900/80 mt-1">
            This permanently deletes your account, all your trips, and your journal notes with their photos. It cannot be undone.
          </p>
          <button
            onClick={openDelete}
            className="press mt-3 flex items-center gap-2 bg-red-700 text-white font-semibold px-5 py-2.5 rounded-xl hover:bg-red-800"
          >
            <span className="material-symbols-outlined text-lg">delete_forever</span>
            Delete my account
          </button>
        </Reveal>

        {/* About */}
        <Reveal as="section" className="mx-5 mt-4 bg-surface-container border border-outline-variant/40 rounded-2xl p-4">
          <h3 className="font-serif text-xl font-semibold text-on-surface">About Wanderly</h3>
          <p className="text-sm text-on-surface-variant mt-1">
            Wanderly is a student project. Plans and costs are AI estimates for planning only, so please verify prices and availability before booking.
          </p>
          <p className="text-[11px] font-bold uppercase tracking-wide text-primary mt-3">Data and services</p>
          <ul className="mt-1 space-y-1">
            {CREDITS.map((c) => (
              <li key={c.name} className="text-sm text-on-surface-variant">
                <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-primary font-semibold underline">
                  {c.name}
                </a>
                {' '}for {c.use}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>

      <BottomNav active="" />

      {/* Delete confirmation sheet */}
      {deleteOpen && (
        <div
          className="overlay-in fixed inset-0 z-50 bg-black/50 flex items-end justify-center"
          onClick={() => !deleting && setDeleteOpen(false)}
        >
          <form
            onSubmit={confirmDelete}
            className="sheet-in w-full max-w-md bg-background rounded-t-3xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-red-700">This cannot be undone</p>
                <h3 className="font-serif text-2xl font-semibold text-on-surface">Delete your account?</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                disabled={deleting}
                aria-label="Close"
                className="press w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            {noPassword ? (
              <>
                <p className="text-sm text-on-surface-variant mt-3">
                  Your trips, journal notes and photos will be removed for good. Choose your Google account again to confirm that it is you. The account is deleted right after.
                </p>
                <div className="mt-4">
                  {googleEnabled ? (
                    <GoogleButton onCredential={(credential) => deleteAccount({ credential })} disabled={deleting} />
                  ) : (
                    <p className="text-sm text-red-700">Google sign-in is not set up here, so this account cannot be confirmed.</p>
                  )}
                </div>
                <Message type="error">{deleteError}</Message>
                <div className="flex gap-3 mt-4">
                  <button
                    type="button"
                    onClick={() => setDeleteOpen(false)}
                    disabled={deleting}
                    className="press flex-1 px-5 py-3 rounded-xl border border-outline-variant font-semibold bg-white disabled:opacity-50"
                  >
                    {deleting ? 'Deleting...' : 'Cancel'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-on-surface-variant mt-3">
                  Your trips, journal notes and photos will be removed for good. Enter your password to confirm.
                </p>
                <input
                  type="password"
                  value={deletePw}
                  onChange={(e) => setDeletePw(e.target.value)}
                  placeholder="Your password"
                  autoComplete="current-password"
                  autoFocus
                  className="w-full mt-3 px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-lowest outline-none focus:border-red-600 transition-colors"
                />
                <Message type="error">{deleteError}</Message>

                <div className="flex gap-3 mt-4">
                  <button
                    type="button"
                    onClick={() => setDeleteOpen(false)}
                    disabled={deleting}
                    className="press px-5 py-3 rounded-xl border border-outline-variant font-semibold bg-white disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={deleting}
                    className="press flex-1 bg-red-700 text-white py-3 rounded-xl font-semibold hover:bg-red-800 disabled:opacity-60"
                  >
                    {deleting ? 'Deleting...' : 'Yes, delete everything'}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}