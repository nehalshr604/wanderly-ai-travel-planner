import { useState, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { apiRequest, saveSession } from '../utils/api';
import GoogleButton, { googleEnabled } from '../components/GoogleButton';

// Common typos of big email providers (the server checks these too)
const DOMAIN_FIXES = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.cmo': 'gmail.com',
  'gmail.co': 'gmail.com', 'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.con': 'hotmail.com',
  'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'outlok.com': 'outlook.com',
  'outlook.con': 'outlook.com', 'icloud.con': 'icloud.com',
};

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  // The page the user wanted before being sent to login (set by ProtectedRoute)
  const wanted = location.state?.from;

  const [mode, setMode] = useState('signin'); // 'signin' or 'signup'
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isSignin = mode === 'signin';

  // A suggestion when the email looks like a typo, for example name@gmial.com
  const match = form.email.trim().toLowerCase().match(/^(.+)@([^@\s]+)$/);
  const suggestion = match && DOMAIN_FIXES[match[2]] ? `${match[1]}@${DOMAIN_FIXES[match[2]]}` : null;

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const switchMode = (next) => {
    setMode(next);
    setError(''); // clear the old error when switching tabs
  };

  // After a successful login: go back to the page the user wanted, otherwise to the dashboard
  const finish = (data) => {
    saveSession(data); // stores token + user in localStorage
    if (wanted?.pathname && wanted.pathname !== '/login') {
      navigate(wanted.pathname, { replace: true, state: wanted.state });
    } else {
      navigate('/dashboard', { replace: true });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault(); // stops the browser from reloading the page
    setError('');
    setLoading(true);

    try {
      const email = form.email.trim();
      const path = isSignin ? '/auth/login' : '/auth/register';
      const body = isSignin
        ? { email, password: form.password }
        : { name: form.name, email, password: form.password };

      finish(await apiRequest(path, { method: 'POST', body }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false); // runs whether it succeeded or failed
    }
  };

  // The token that Google gives after the user picks an account
  const handleGoogle = useCallback(async (credential) => {
    setError('');
    setLoading(true);
    try {
      finish(await apiRequest('/auth/google', { method: 'POST', body: { credential } }));
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-md mx-auto">
        {/* Header */}
        <header className="flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">menu_book</span>
            <h1 className="font-serif italic text-2xl text-primary">Wanderly</h1>
          </div>
          <button onClick={() => navigate('/')} aria-label="Close" className="press">
            <span className="material-symbols-outlined text-on-surface">close</span>
          </button>
        </header>

        {/* Hero image with quote. The photo zooms in very slowly. */}
        <div className="relative h-72 overflow-hidden">
          <div
            className="kenburns absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: "url('https://images.unsplash.com/photo-1545569341-9eb8b30979d9?w=900')" }}
          ></div>
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/10"></div>
          <span className="fade-up absolute top-4 left-4 bg-white/20 backdrop-blur-sm text-white text-[11px] font-bold tracking-widest uppercase px-3 py-1 rounded-full">
            Vol. 08 • The Curated Expedition
          </span>
          <div className="fade-up absolute bottom-6 left-5 right-5 text-white" style={{ '--i': 2 }}>
            <p className="font-serif italic text-xl leading-snug">
              "To travel is to discover that everyone is wrong about other countries."
            </p>
            <p className="text-xs font-bold uppercase tracking-wide mt-2">— Aldous Huxley</p>
          </div>
        </div>

        {/* Form card */}
        <div className="fade-up -mt-4 relative bg-surface-container-lowest rounded-t-3xl px-5 pt-5 pb-10 shadow-lg" style={{ '--i': 3 }}>
          {/* Tabs. The white pill slides to the tab you pick. */}
          <div className="relative flex bg-surface-container rounded-xl p-1 mb-6">
            <span
              className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-white shadow-sm transition-transform duration-300 ease-out motion-reduce:transition-none ${
                isSignin ? 'translate-x-0' : 'translate-x-full'
              }`}
            ></span>
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`press relative z-10 flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${
                isSignin ? 'text-primary' : 'text-on-surface-variant'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`press relative z-10 flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${
                !isSignin ? 'text-primary' : 'text-on-surface-variant'
              }`}
            >
              Create Account
            </button>
          </div>

          <div key={mode} className="fade-up">
            <h2 className="font-serif text-3xl font-semibold text-on-surface">
              {isSignin ? 'Welcome back, traveler' : 'Begin your journey'}
            </h2>
            <p className="text-on-surface-variant mt-2 mb-6">
              {isSignin
                ? 'Enter your coordinates to access your saved journeys.'
                : 'Create an account to start planning and saving your expeditions.'}
            </p>
          </div>

          {/* Google */}
          {googleEnabled && (
            <>
              <GoogleButton onCredential={handleGoogle} disabled={loading} text={isSignin ? 'signin_with' : 'signup_with'} />
              <div className="flex items-center gap-3 my-5">
                <span className="flex-1 h-px bg-outline-variant/60"></span>
                <span className="text-xs text-on-surface-variant uppercase tracking-wide">or use your email</span>
                <span className="flex-1 h-px bg-outline-variant/60"></span>
              </div>
            </>
          )}

          <form onSubmit={handleSubmit}>
            {/* Name: only on signup */}
            {!isSignin && (
              <div className="pop-in mb-4">
                <label className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">Full Name</label>
                <div className="flex items-center gap-3 mt-1 px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-low focus-within:border-primary transition-colors">
                  <span className="material-symbols-outlined text-on-surface-variant text-xl">person</span>
                  <input
                    type="text" name="name" value={form.name} onChange={handleChange} required
                    maxLength={60} autoComplete="name"
                    placeholder="Your name"
                    className="flex-1 bg-transparent outline-none text-on-surface"
                  />
                </div>
              </div>
            )}

            {/* Email */}
            <div className="mb-4">
              <label className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">Email Address</label>
              <div className="flex items-center gap-3 mt-1 px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-low focus-within:border-primary transition-colors">
                <span className="material-symbols-outlined text-on-surface-variant text-xl">mail</span>
                <input
                  type="email" name="email" value={form.email} onChange={handleChange} required
                  maxLength={254} autoComplete="email"
                  placeholder="you@example.com"
                  className="flex-1 bg-transparent outline-none text-on-surface"
                />
              </div>
              {suggestion && (
                <p className="pop-in text-xs text-on-surface-variant mt-1.5">
                  Did you mean{' '}
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, email: suggestion })}
                    className="text-primary font-semibold underline"
                  >
                    {suggestion}
                  </button>
                  ?
                </p>
              )}
            </div>

            {/* Password */}
            <div className="mb-4">
              <label className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">Password</label>
              <div className="flex items-center gap-3 mt-1 px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-low focus-within:border-primary transition-colors">
                <span className="material-symbols-outlined text-on-surface-variant text-xl">lock</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password" value={form.password} onChange={handleChange} required minLength={6} maxLength={72}
                  autoComplete={isSignin ? 'current-password' : 'new-password'}
                  placeholder="At least 6 characters"
                  className="flex-1 bg-transparent outline-none text-on-surface"
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Show password" className="press">
                  <span className="material-symbols-outlined text-on-surface-variant text-xl">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {/* Error message from the server. It shakes every time a new error appears. */}
            {error && (
              <div key={error} className="shake flex items-start gap-2 mb-4 bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-sm">
                <span className="material-symbols-outlined text-lg">error</span>
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="press sheen w-full bg-primary text-white py-3.5 rounded-xl font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              {loading ? (
                <>
                  <span className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                  Please wait...
                </>
              ) : (
                <>
                  {isSignin ? 'Log In to Wanderly' : 'Create My Account'}
                  <span className="material-symbols-outlined text-lg">arrow_forward</span>
                </>
              )}
            </button>
          </form>

          {/* Switch mode text */}
          <p className="text-center text-sm text-on-surface-variant mt-6 pt-5 border-t border-outline-variant/50">
            {isSignin ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => switchMode(isSignin ? 'signup' : 'signin')}
              className="press text-primary font-semibold"
            >
              {isSignin ? 'Sign Up ↗' : 'Sign In ↗'}
            </button>
          </p>

          <p className="text-center text-[11px] text-on-surface-variant/80 mt-4 leading-relaxed">
            Wanderly is a student project.
            {googleEnabled
              ? ' With Google, we only receive your name and email. We never see your Google password.'
              : ' Please use a test email and a password you do not use anywhere else.'}
          </p>
        </div>
      </div>
    </div>
  );
}