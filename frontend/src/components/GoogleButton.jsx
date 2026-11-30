import { useEffect, useRef, useState } from 'react';

// The "Continue with Google" button. It uses Google's own library, which draws the button
// and gives us a signed ID token when the user picks an account.
// Nothing is shown if VITE_GOOGLE_CLIENT_ID is not set, so the app still works without Google.

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

export const googleEnabled = !!CLIENT_ID;

let scriptPromise = null;
let initialized = false;
let handler = null; // the function that receives the token, set by the button that is on screen

function loadScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => {
        scriptPromise = null; // allows a new try later
        reject(new Error('Google script did not load'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

export default function GoogleButton({ onCredential, text = 'continue_with', disabled = false }) {
  const holder = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Always call the latest function that the page gave us
  useEffect(() => {
    handler = (response) => response?.credential && onCredential(response.credential);
    return () => { handler = null; };
  }, [onCredential]);

  useEffect(() => {
    if (!CLIENT_ID) return undefined;
    let cancelled = false;

    loadScript()
      .then(() => {
        if (cancelled || !holder.current) return;
        // Google wants initialize() to be called only once
        if (!initialized) {
          window.google.accounts.id.initialize({
            client_id: CLIENT_ID,
            callback: (response) => handler && handler(response),
          });
          initialized = true;
        }
        holder.current.innerHTML = '';
        const dark = document.documentElement.classList.contains('dark');
        const width = Math.min(380, Math.max(240, holder.current.offsetWidth || 320));
        window.google.accounts.id.renderButton(holder.current, {
          type: 'standard',
          theme: dark ? 'filled_black' : 'outline',
          size: 'large',
          shape: 'pill',
          text,
          width,
        });
        setReady(true);
      })
      .catch(() => { if (!cancelled) setFailed(true); });

    return () => { cancelled = true; };
  }, [text]);

  if (!CLIENT_ID) return null;

  return (
    <div className={disabled ? 'pointer-events-none opacity-60' : ''}>
      {!ready && !failed && <div className="skeleton h-11 w-full"></div>}
      <div ref={holder} className="flex justify-center"></div>
      {failed && (
        <p className="text-xs text-on-surface-variant text-center">
          Google sign-in is not available right now. You can use your email and password.
        </p>
      )}
    </div>
  );
}