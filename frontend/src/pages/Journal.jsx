import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import BottomNav from '../components/BottomNav';
import { useConfirm, useToast } from '../components/Dialogs';

import Avatar from '../components/Avatar';
import { apiRequest, getStoredUser } from '../utils/api';
import { compressPhoto } from '../utils/photos';

const MAX_BODY = 5000;
const MAX_PHOTOS = 3;
const EMPTY = { title: '', date: '', tripId: '', body: '' };

const todayStr = () => new Date().toLocaleDateString('en-CA');
const prettyDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// Newest memory first
const sortEntries = (list) =>
  [...list].sort((a, b) => b.date.localeCompare(a.date) || String(b.updatedAt).localeCompare(String(a.updatedAt)));

// A grey shimmering card, shown while the notes are loading
function SkeletonNote() {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm border-l-4 border-l-secondary/30">
      <div className="skeleton h-3 w-24"></div>
      <div className="skeleton h-5 w-2/3 mt-3"></div>
      <div className="skeleton h-3 w-full mt-3"></div>
      <div className="skeleton h-3 w-4/5 mt-2"></div>
    </div>
  );
}

export default function Journal() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [trips, setTrips] = useState([]); // for the "which trip" list
  const tripsRequested = useRef(false);

  const [editor, setEditor] = useState(null); // null = closed, else { id, loading, failed }
  const [form, setForm] = useState(EMPTY);
  const [initial, setInitial] = useState(EMPTY); // what the form looked like when it opened
  const [linkedName, setLinkedName] = useState(''); // name of the linked trip, even if it was deleted
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState('');

  // Photos: each one is { key, id?, thumb, full? }. A photo with an id is already saved.
  const [photos, setPhotos] = useState([]);
  const [initialSig, setInitialSig] = useState(''); // the photos when the editor opened
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [viewer, setViewer] = useState(null); // index of the photo shown large
  const fileRef = useRef(null);

  // ---------- Load the notes ----------
  useEffect(() => {
    let cancelled = false;
    apiRequest('/journal')
      .then((data) => { if (!cancelled) setEntries(data.entries); })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message);
        // The session ended (token expired or invalid), so go back to login
        if (!localStorage.getItem('wanderly_token')) navigate('/login');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [navigate]);

  // The saved trips are loaded once, when the editor is opened for the first time
  const loadTrips = () => {
    if (tripsRequested.current) return;
    tripsRequested.current = true;
    apiRequest('/trips')
      .then((data) => setTrips(data.trips))
      .catch(() => { tripsRequested.current = false; }); // try again next time
  };

  // ---------- Open and close the editor ----------
  const resetPhotos = (list) => {
    setPhotos(list);
    setInitialSig(list.map((p) => p.key).join('|'));
    setPhotoError('');
    setViewer(null);
  };

  const openNew = () => {
    loadTrips();
    const fresh = { ...EMPTY, date: todayStr() };
    setForm(fresh);
    setInitial(fresh);
    setLinkedName('');
    setEditorError('');
    resetPhotos([]);
    setEditor({ id: null, loading: false, failed: false });
  };

  const openEntry = async (id) => {
    loadTrips();
    setForm(EMPTY);
    setInitial(EMPTY);
    setLinkedName('');
    setEditorError('');
    resetPhotos([]);
    setEditor({ id, loading: true, failed: false });
    try {
      const data = await apiRequest(`/journal/${id}`);
      const e = data.entry;
      const loaded = { title: e.title, date: e.date, tripId: e.tripId || '', body: e.body };
      setForm(loaded);
      setInitial(loaded);
      setLinkedName(e.tripName || '');
      resetPhotos((e.photos || []).map((p) => ({ key: p.id, id: p.id, thumb: p.thumb, full: p.full })));
      setEditor({ id, loading: false, failed: false });
    } catch (err) {
      setEditorError(err.message);
      setEditor({ id, loading: false, failed: true });
    }
  };

  const photoSig = photos.map((p) => p.key).join('|');
  const dirty = JSON.stringify(form) !== JSON.stringify(initial) || photoSig !== initialSig;

  const closeEditor = async () => {
    if (saving || photoBusy) return;
    if (dirty) {
      const ok = await confirm({
        title: 'Discard your changes?',
        message: 'What you wrote or added in this note has not been saved yet.',
        confirmText: 'Discard',
        cancelText: 'Keep editing',
        tone: 'danger',
        icon: 'edit_off',
      });
      if (!ok) return;
    }
    setViewer(null);
    setEditor(null);
  };

  const change = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  // ---------- Photos ----------
  const addPhotos = async (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = ''; // lets the same photo be chosen again later
    const room = MAX_PHOTOS - photos.length;
    if (picked.length === 0 || room <= 0) return;

    setPhotoError(picked.length > room ? `You can add up to ${MAX_PHOTOS} photos to a note.` : '');
    setPhotoBusy(true);
    const added = [];
    for (const file of picked.slice(0, room)) {
      try {
        const { full, thumb } = await compressPhoto(file);
        added.push({ key: `new-${Date.now()}-${added.length}`, thumb, full });
      } catch (err) {
        setPhotoError(err.message);
      }
    }
    setPhotos((prev) => [...prev, ...added].slice(0, MAX_PHOTOS));
    setPhotoBusy(false);
  };

  const removePhoto = (key) => {
    setPhotos((prev) => prev.filter((p) => p.key !== key));
    setPhotoError('');
  };

  const moveViewer = (step) => {
    setViewer((i) => (i + step + photos.length) % photos.length);
  };

  // ---------- Save and delete ----------
  const save = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setEditorError('Please give your note a title.');
      return;
    }
    const isNew = !editor.id;
    setSaving(true);
    setEditorError('');
    try {
      const body = {
        title: form.title,
        date: form.date,
        tripId: form.tripId || null,
        body: form.body,
        // A saved photo is sent as just its id. A new one is sent with its data.
        photos: photos.map((p) => (p.id ? { id: p.id } : { full: p.full, thumb: p.thumb })),
      };
      const data = isNew
        ? await apiRequest('/journal', { method: 'POST', body })
        : await apiRequest(`/journal/${editor.id}`, { method: 'PUT', body });

      const n = data.entry;
      const item = {
        id: n.id,
        title: n.title,
        date: n.date,
        tripId: n.tripId,
        tripName: n.tripName,
        updatedAt: n.updatedAt,
        preview: n.body.slice(0, 160),
        photoCount: n.photos.length,
        cover: n.photos[0]?.thumb || null,
      };
      setEntries((prev) => sortEntries([item, ...prev.filter((x) => x.id !== item.id)]));
      setViewer(null);
      setEditor(null);
      toast.success(isNew ? 'Note saved to your journal.' : 'Note updated.');
    } catch (err) {
      setEditorError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this note?',
      message: 'The note and its photos will be removed for good.',
      confirmText: 'Delete note',
      tone: 'danger',
      icon: 'delete',
    });
    if (!ok) return;
    setSaving(true);
    try {
      await apiRequest(`/journal/${editor.id}`, { method: 'DELETE' });
      setEntries((prev) => prev.filter((x) => x.id !== editor.id));
      setViewer(null);
      setEditor(null);
      toast.success('Note deleted.');
    } catch (err) {
      setEditorError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const tripKnown = trips.some((t) => t.id === form.tripId);
  const busy = saving || photoBusy;

  return (
    <div className="min-h-screen bg-background pb-36">
      <div className="max-w-md mx-auto">
        {/* Header */}
        <header className="flex items-center justify-between px-5 py-4 sticky top-0 bg-background/95 backdrop-blur-sm z-20">
          <span className="material-symbols-outlined text-primary" aria-hidden="true">menu_book</span>
          <h1 className="font-serif italic text-2xl text-primary">Wanderly</h1>
                    <button onClick={() => navigate('/settings')} aria-label="Settings" title="Settings" className="press rounded-full">
            <Avatar id={getStoredUser().avatar} name={getStoredUser().name} size={36} />
          </button>
        </header>

        {/* Title */}
        <section className="px-5 mt-2 fade-up" style={{ '--i': 0 }}>
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            Memories • Field Notes
          </p>
          <h2 className="font-serif text-4xl font-semibold text-on-surface mt-2">Your Journal</h2>
          <p className="text-on-surface-variant mt-1">Your trips, in your own words.</p>
          {!loading && !error && entries.length > 0 && (
            <p className="text-xs text-on-surface-variant mt-2">
              {entries.length} {entries.length === 1 ? 'note' : 'notes'}
            </p>
          )}
        </section>

        {/* Notes */}
        <section className="px-5 mt-5 space-y-4">
          {loading && (
            <>
              <SkeletonNote />
              <SkeletonNote />
            </>
          )}

          {!loading && error && (
            <div className="shake flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-sm">
              <span className="material-symbols-outlined text-lg">error</span>
              <span>{error}</span>
            </div>
          )}

          {!loading && !error && entries.length === 0 && (
            <div className="pop-in text-center bg-surface-container-lowest border border-dashed border-outline-variant rounded-2xl py-10 px-6">
              <span className="float material-symbols-outlined text-5xl text-primary/60">edit_note</span>
              <h3 className="font-serif text-xl font-semibold text-on-surface mt-2">No notes yet</h3>
              <p className="text-sm text-on-surface-variant mt-1">
                Write about a trip you took, and add a few photos. Tap the button below to start your first note.
              </p>
              <button
                onClick={openNew}
                className="press sheen mt-4 bg-primary text-white font-semibold px-5 py-2.5 rounded-xl hover:opacity-90"
              >
                Write a note
              </button>
            </div>
          )}

          {entries.map((e, i) => (
            <button
              key={e.id}
              onClick={() => openEntry(e.id)}
              className="lift press fade-up block w-full text-left bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-sm border-l-4 border-l-secondary"
              style={{ '--i': Math.min(i, 6) }}
            >
              <div className="flex gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-secondary">{prettyDate(e.date)}</p>
                  <h3 className="font-serif text-xl font-semibold text-on-surface mt-1">{e.title}</h3>
                  {e.tripName && (
                    <span className="inline-flex items-center gap-1 mt-2 bg-surface-container-high text-on-surface-variant text-[11px] font-semibold px-2 py-0.5 rounded-full">
                      <span className="material-symbols-outlined text-sm text-primary">map</span>
                      {e.tripName}
                    </span>
                  )}
                  {e.preview && (
                    <p className="text-sm text-on-surface-variant mt-2 line-clamp-2 whitespace-pre-line">{e.preview}</p>
                  )}
                </div>
                {e.cover && (
                  <div className="relative shrink-0">
                    <img src={e.cover} alt="" className="w-16 h-16 rounded-xl object-cover" />
                    {e.photoCount > 1 && (
                      <span className="absolute -bottom-1 -right-1 bg-primary text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                        +{e.photoCount - 1}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </button>
          ))}
        </section>
      </div>

      {/* Add button (stays inside the phone-width column on big screens) */}
      {!loading && !error && entries.length > 0 && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 w-full max-w-md px-5 flex justify-end pointer-events-none z-20">
          <button
            onClick={openNew}
            aria-label="Write a new note"
            className="press pop-in pointer-events-auto w-14 h-14 rounded-full bg-primary text-white shadow-lg flex items-center justify-center hover:opacity-90"
          >
            <span className="material-symbols-outlined text-3xl">add</span>
          </button>
        </div>
      )}

      <BottomNav active="Journal" />

      {/* Editor */}
      {editor && (
        <div className="overlay-in fixed inset-0 z-50 bg-black/50 flex items-end justify-center" onClick={closeEditor}>
          <form
            onSubmit={save}
            className="sheet-in w-full max-w-md bg-background rounded-t-3xl p-5 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Field Notes</p>
                <h3 className="font-serif text-2xl font-semibold text-on-surface">
                  {editor.id ? 'Your note' : 'New note'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                aria-label="Close"
                className="press w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            {editor.loading && (
              <div className="mt-4 space-y-3">
                <div className="skeleton h-12 w-full"></div>
                <div className="skeleton h-12 w-full"></div>
                <div className="skeleton h-40 w-full"></div>
              </div>
            )}

            {editor.failed && (
              <div className="shake mt-4 bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-sm">
                {editorError || 'We could not open this note.'}
              </div>
            )}

            {!editor.loading && !editor.failed && (
              <>
                <label className="block text-sm font-semibold text-on-surface mt-4">Title</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => change('title', e.target.value)}
                  maxLength={100}
                  placeholder="e.g. Sunrise at Amer Fort"
                  className="w-full mt-1 px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-lowest outline-none focus:border-primary transition-colors"
                />

                <div className="grid grid-cols-2 gap-3 mt-4">
                  <div>
                    <label className="block text-sm font-semibold text-on-surface">Date</label>
                    <input
                      type="date"
                      value={form.date}
                      max={todayStr()}
                      onChange={(e) => change('date', e.target.value)}
                      className="w-full mt-1 px-3 py-3 rounded-xl border border-outline-variant bg-surface-container-lowest outline-none focus:border-primary transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-on-surface">Trip (optional)</label>
                    <select
                      value={form.tripId}
                      onChange={(e) => change('tripId', e.target.value)}
                      className="w-full mt-1 px-3 py-3 rounded-xl border border-outline-variant bg-surface-container-lowest outline-none focus:border-primary transition-colors"
                    >
                      <option value="">No trip linked</option>
                      {form.tripId && !tripKnown && <option value={form.tripId}>{linkedName || 'Linked trip'}</option>}
                      {trips.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.destination} · {t.days}d
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="block text-sm font-semibold text-on-surface mt-4">Your memories</label>
                <textarea
                  value={form.body}
                  onChange={(e) => change('body', e.target.value)}
                  maxLength={MAX_BODY}
                  rows={7}
                  placeholder="What did you see, eat, feel? Write it down while it is fresh..."
                  className="w-full mt-1 p-4 rounded-xl border border-outline-variant bg-surface-container-lowest outline-none focus:border-primary transition-colors text-sm leading-relaxed"
                />
                <p className="text-[11px] text-on-surface-variant text-right mt-1">
                  {form.body.length} / {MAX_BODY}
                </p>

                {/* Photos */}
                <div className="flex items-center justify-between mt-3">
                  <label className="block text-sm font-semibold text-on-surface">Photos</label>
                  <span className="text-[11px] text-on-surface-variant">{photos.length} / {MAX_PHOTOS}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-2">
                  {photos.map((p, i) => (
                    <div key={p.key} className="pop-in relative aspect-square rounded-xl overflow-hidden bg-surface-container-high">
                      <button type="button" onClick={() => setViewer(i)} aria-label="View photo" className="w-full h-full">
                        <img src={p.thumb} alt="" className="w-full h-full object-cover" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removePhoto(p.key)}
                        aria-label="Remove photo"
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined text-base">close</span>
                      </button>
                    </div>
                  ))}

                  {photoBusy && <div className="skeleton aspect-square"></div>}

                  {photos.length < MAX_PHOTOS && !photoBusy && (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="press aspect-square rounded-xl border border-dashed border-outline-variant text-on-surface-variant flex flex-col items-center justify-center gap-1 hover:border-primary hover:text-primary transition-colors"
                    >
                      <span className="material-symbols-outlined text-2xl">add_a_photo</span>
                      <span className="text-[11px] font-semibold">Add photo</span>
                    </button>
                  )}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={addPhotos}
                  className="hidden"
                />
                <p className="text-[11px] text-on-surface-variant mt-2">
                  Photos are resized on your device, and their location data is removed before upload. Only you can see them.
                </p>
                {photoError && <p key={photoError} className="shake text-xs font-semibold text-red-700 mt-2">{photoError}</p>}

                {editorError && (
                  <div key={editorError} className="shake flex items-start gap-2 mt-3 bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-sm">
                    <span className="material-symbols-outlined text-lg">error</span>
                    <span>{editorError}</span>
                  </div>
                )}

                <div className="flex gap-3 mt-5">
                  {editor.id && (
                    <button
                      type="button"
                      onClick={remove}
                      disabled={busy}
                      aria-label="Delete note"
                      className="press px-4 rounded-xl border border-outline-variant bg-white text-red-700 disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined">delete</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={closeEditor}
                    disabled={busy}
                    className="press px-5 py-3 rounded-xl border border-outline-variant font-semibold bg-white disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="press flex-1 bg-primary text-white py-3 rounded-xl font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {saving ? (
                      <>
                        <span className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                        Saving...
                      </>
                    ) : photoBusy ? (
                      'Preparing photo...'
                    ) : (
                      'Save note'
                    )}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {/* Photo viewer */}
      {editor && viewer !== null && photos[viewer] && (
        <div
          className="overlay-in fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setViewer(null)}
        >
          <img
            key={viewer}
            src={photos[viewer].full || photos[viewer].thumb}
            alt="Trip memory"
            className="pop-in max-w-full max-h-[85vh] rounded-lg object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            onClick={() => setViewer(null)}
            aria-label="Close photo"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/20 text-white flex items-center justify-center"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
          {photos.length > 1 && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); moveViewer(-1); }}
                aria-label="Previous photo"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/20 text-white flex items-center justify-center"
              >
                <span className="material-symbols-outlined">chevron_left</span>
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); moveViewer(1); }}
                aria-label="Next photo"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/20 text-white flex items-center justify-center"
              >
                <span className="material-symbols-outlined">chevron_right</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}