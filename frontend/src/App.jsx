import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import './utils/theme'; // applies the saved light or dark theme
import './animations.css';
import './backdrop.css';
import { DialogProvider } from './components/Dialogs';
import Backdrop from './components/Backdrop';
import ProtectedRoute from './components/ProtectedRoute';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Sample from './pages/Sample';
import Planner from './pages/Planner';
import Itinerary from './pages/Itinerary';
import Dashboard from './pages/Dashboard';
import Packing from './pages/Packing';
import Journal from './pages/Journal';
import Settings from './pages/Settings';

// The title in the browser tab for each page
const TITLES = {
  '/': 'Wanderly · Plan trips that linger in memory',
  '/login': 'Log in · Wanderly',
  '/sample': 'Sample trip · Wanderly',
  '/planner': 'Plan a trip · Wanderly',
  '/itinerary': 'Your itinerary · Wanderly',
  '/dashboard': 'My trips · Wanderly',
  '/packing': 'Packing checklist · Wanderly',
  '/journal': 'Journal · Wanderly',
  '/settings': 'Settings · Wanderly',
};

// Runs when the page changes: sets the tab title and starts the new page from the top
function PageEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = TITLES[pathname] || 'Page not found · Wanderly';
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3 px-6 text-center">
      <span className="float material-symbols-outlined text-7xl text-primary/70">explore</span>
      <p className="font-serif text-6xl font-semibold text-primary">404</p>
      <h1 className="font-serif text-2xl text-on-surface">This page took a wrong turn</h1>
      <p className="text-on-surface-variant max-w-xs">The page you are looking for does not exist, or it has moved.</p>
      <div className="flex gap-3 mt-3">
        <Link to="/" className="press px-5 py-3 rounded-xl border border-outline-variant font-semibold bg-white">
          Home
        </Link>
        <Link to="/sample" className="press sheen px-5 py-3 rounded-xl bg-primary text-white font-semibold">
          See a sample trip
        </Link>
      </div>
    </div>
  );
}

// The key changes when the page changes, so the fade-in plays again for each page
function AnimatedRoutes() {
  const location = useLocation();
  return (
    <div key={location.pathname} className="page-enter">
      <Routes location={location}>
        {/* Public pages */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/sample" element={<Sample />} />

        {/* Private pages: need a logged-in user */}
        <Route path="/planner" element={<ProtectedRoute><Planner /></ProtectedRoute>} />
        <Route path="/itinerary" element={<ProtectedRoute><Itinerary /></ProtectedRoute>} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/packing" element={<ProtectedRoute><Packing /></ProtectedRoute>} />
        <Route path="/journal" element={<ProtectedRoute><Journal /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      {/* One provider gives every page the confirm dialogs and toast messages */}
      <DialogProvider>
        <PageEffects />
        {/* The background shows only on bigger screens. The app sits in a frame above it. */}
        <Backdrop />
        <div className="app-frame">
          <AnimatedRoutes />
        </div>
      </DialogProvider>
    </BrowserRouter>
  );
}

export default App;