import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './dialogs.css';

// One place for every confirm dialog and toast message of the app.
//   const confirm = useConfirm();
//   if (await confirm({ title: 'Delete this trip?', tone: 'danger' })) { ... }
//   const toast = useToast();
//   toast.success('Trip saved.');

const DialogContext = createContext(null);

export const useConfirm = () => useContext(DialogContext).confirm;
export const useToast = () => useContext(DialogContext).toast;

const TOAST_STYLES = {
  success: { icon: 'check_circle', iconClass: 'text-secondary', accent: 'border-l-secondary' },
  error: { icon: 'error', iconClass: 'text-red-700', accent: 'border-l-red-600' },
  info: { icon: 'info', iconClass: 'text-primary', accent: 'border-l-primary' },
};

// ---------- The confirm dialog ----------
function ConfirmDialog({ options, onResult }) {
  const { title, message, confirmText = 'Confirm', cancelText = 'Cancel', tone = 'default', icon } = options;
  const danger = tone === 'danger';
  const cancelRef = useRef(null);
  const confirmRef = useRef(null);

  // On open: stop the page behind from scrolling and move focus into the dialog.
  // On close: give the page its scrolling and focus back.
  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // For a risky action, focus starts on Cancel, so pressing Enter by mistake does no harm
    (danger ? cancelRef : confirmRef).current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (previous && typeof previous.focus === 'function') previous.focus();
    };
  }, [danger]);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onResult(false);
    }
    // Keep the Tab key inside the dialog
    if (e.key === 'Tab') {
      const first = cancelRef.current;
      const last = confirmRef.current;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div
      className="dlg-overlay fixed inset-0 z-[100] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onResult(false)}
      onKeyDown={onKeyDown}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dlg-title"
        aria-describedby={message ? 'dlg-message' : undefined}
        className="dlg-card w-full max-w-sm bg-background border border-outline-variant/50 rounded-2xl shadow-2xl p-5"
      >
        <div className="flex items-start gap-3">
          <span
            className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center ${
              danger ? 'bg-red-50 text-red-700' : 'bg-primary/10 text-primary'
            }`}
          >
            <span className="material-symbols-outlined">{icon || (danger ? 'warning' : 'help')}</span>
          </span>
          <div className="min-w-0">
            <h2 id="dlg-title" className="font-serif text-xl font-semibold text-on-surface leading-snug">
              {title}
            </h2>
            {message && (
              <p id="dlg-message" className="text-sm text-on-surface-variant mt-1">
                {message}
              </p>
            )}
          </div>
        </div>

        <div className="flex gap-3 mt-5">
          <button
            ref={cancelRef}
            type="button"
            onClick={() => onResult(false)}
            className="press flex-1 px-4 py-2.5 rounded-xl border border-outline-variant bg-white font-semibold text-on-surface"
          >
            {cancelText}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => onResult(true)}
            className={`press flex-1 px-4 py-2.5 rounded-xl text-white font-semibold ${
              danger ? 'bg-red-700 hover:bg-red-800' : 'bg-primary hover:opacity-90'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- The toast messages ----------
function ToastStack({ toasts, onClose }) {
  return (
    <div
      className="fixed top-3 left-0 right-0 z-[110] flex flex-col items-center gap-2 px-3 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const style = TOAST_STYLES[t.type] || TOAST_STYLES.info;
        return (
          <div
            key={t.id}
            role={t.type === 'error' ? 'alert' : 'status'}
            className={`${t.leaving ? 'toast-leave' : 'toast-enter'} pointer-events-auto w-full max-w-sm flex items-start gap-3 bg-surface-container-lowest border border-outline-variant/60 border-l-4 ${style.accent} rounded-xl shadow-lg px-4 py-3`}
          >
            <span className={`material-symbols-outlined text-xl ${style.iconClass}`}>{style.icon}</span>
            <p className="flex-1 text-sm text-on-surface pt-0.5">{t.message}</p>
            <button
              type="button"
              onClick={() => onClose(t.id)}
              aria-label="Dismiss message"
              className="press shrink-0 text-on-surface-variant"
            >
              <span className="material-symbols-outlined text-lg">close</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

// ---------- The provider: wrap the whole app in it once (see App.jsx) ----------
export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const pending = useRef(null); // the promise of the dialog that is open
  const [toasts, setToasts] = useState([]);
  const counter = useRef(0);

  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        if (pending.current) pending.current.resolve(false); // a new dialog closes an older one
        pending.current = { resolve };
        setDialog(options);
      }),
    []
  );

  const finish = useCallback((result) => {
    const current = pending.current;
    pending.current = null;
    setDialog(null);
    if (current) current.resolve(result);
  }, []);

  const removeToast = useCallback((id) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  // The toast slides out first, then it is removed
  const closeToast = useCallback(
    (id) => {
      setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
      setTimeout(() => removeToast(id), 220);
    },
    [removeToast]
  );

  const push = useCallback(
    (type, message) => {
      const text = String(message || '').trim();
      if (!text) return;
      const id = ++counter.current;
      setToasts((prev) => {
        if (prev.some((t) => t.message === text && !t.leaving)) return prev; // the same message is not shown twice
        return [...prev.slice(-2), { id, type, message: text, leaving: false }]; // at most 3 at a time
      });
      setTimeout(() => closeToast(id), type === 'error' ? 6500 : 4000);
    },
    [closeToast]
  );

  const toast = useMemo(
    () => ({
      success: (message) => push('success', message),
      error: (message) => push('error', message),
      info: (message) => push('info', message),
    }),
    [push]
  );

  const value = useMemo(() => ({ confirm, toast }), [confirm, toast]);

  return (
    <DialogContext.Provider value={value}>
      {children}
      {createPortal(
        <>
          {dialog && <ConfirmDialog options={dialog} onResult={finish} />}
          <ToastStack toasts={toasts} onClose={closeToast} />
        </>,
        document.body
      )}
    </DialogContext.Provider>
  );
}