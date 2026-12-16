import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { GAME_NAMES, money } from '../format.js';
import Sparkline from './Sparkline.jsx';
import { fileSize, shrinkPhoto } from '../photo.js';

const EMPTY = {
  game: 'sports', rarity: '', language: '',
  player: '', year: '', brand: '', set_name: '', card_number: '', parallel: '', serial_number: '',
  sport: '', grade: '', quantity: 1, purchase_price: '', current_price: '', location: '',
  personal_collection: false, alert_threshold_pct: '', notes: '',
};

// New cards start as whichever type was used last, so logging a stack of
// Pokémon cards doesn't mean switching every time.
const LAST_GAME_KEY = 'cardtracker.lastGame';
function lastGame() {
  try {
    return localStorage.getItem(LAST_GAME_KEY) === 'pokemon' ? 'pokemon' : 'sports';
  } catch {
    return 'sports';
  }
}

export default function CardForm({ cardId, onClose, onSaved }) {
  const [card, setCard] = useState(cardId ? null : { ...EMPTY, game: lastGame() });
  const [history, setHistory] = useState([]);
  const [photo, setPhoto] = useState(null);
  // While a new photo is being shrunk, and what it was shrunk from/to.
  const [preparing, setPreparing] = useState(false);
  const [photoNote, setPhotoNote] = useState('');
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!cardId) return;
    api
      .getCard(cardId)
      .then(({ history, ...c }) => {
        // Inputs need '' rather than null.
        setCard(Object.fromEntries(Object.entries({ ...EMPTY, ...c }).map(([k, v]) => [k, v ?? ''])));
        setHistory(history);
        setPreview(c.photo_url);
      })
      .catch((e) => setError(e.message));
  }, [cardId]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  // A photo was taken or chosen: shrink it, then show it.
  async function pickPhoto(e) {
    const file = e.target.files[0];
    e.target.value = ''; // so picking the same file again still triggers this
    if (!file) return;
    setPreparing(true);
    setPhotoNote('');
    try {
      const small = await shrinkPhoto(file);
      setPhoto(small);
      setPhotoNote(small === file ? `Photo: ${fileSize(file.size)}` : `Photo shrunk from ${fileSize(file.size)} to ${fileSize(small.size)}`);
    } finally {
      setPreparing(false);
    }
  }

  const pokemon = card?.game === 'pokemon';
  function setGame(game) {
    setCard((c) => ({ ...c, game }));
    try {
      localStorage.setItem(LAST_GAME_KEY, game);
    } catch {
      // Storage blocked: just don't remember the choice.
    }
  }

  const set = (field) => (e) =>
    setCard((c) => ({ ...c, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const fd = new FormData();
    for (const k of Object.keys(EMPTY)) fd.set(k, String(card[k] ?? ''));
    if (photo) fd.set('photo', photo);
    try {
      if (cardId) await api.updateCard(cardId, fd);
      else await api.createCard(fd);
      onSaved(cardId ? 'Card updated.' : `Added ${card.player}.`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete ${card.player}? This can't be undone.`)) return;
    try {
      await api.deleteCard(cardId);
      onSaved('Card deleted.');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <h2>{cardId ? 'Edit card' : 'Add card'}</h2>
          <button className="link" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {!card ? (
          <p className="muted">{error || 'Loading…'}</p>
        ) : (
          <form onSubmit={submit} className="card-form">
            <div className="photo-col">
              <div className={`photo-drop${preview ? ' has-photo' : ''}`}>
                {preview ? <img src={preview} alt="Card" /> : <span>{preparing ? 'Preparing photo…' : 'No photo yet'}</span>}
              </div>
              {/* Two buttons: phones open the camera for the first and the
                  photo library for the second. On a computer both open a file picker. */}
              <div className="photo-buttons">
                <label className="button">
                  📷 Take photo
                  <input type="file" accept="image/*" capture="environment" hidden onChange={pickPhoto} />
                </label>
                <label className="button">
                  Choose photo
                  <input type="file" accept="image/*" hidden onChange={pickPhoto} />
                </label>
              </div>
              {photoNote && <span className="muted small">{photoNote}</span>}
              {history.length > 0 && (
                <div className="history">
                  <span className="muted">Price history</span>
                  <Sparkline history={history} />
                  <span className="muted small">
                    {history.length} checks · low {money(Math.min(...history.map((h) => h.price)))} · high{' '}
                    {money(Math.max(...history.map((h) => h.price)))}
                  </span>
                </div>
              )}
            </div>

            <div className="fields">
              {/* Sports or Pokémon: decides which fields show below. */}
              <div className="choice wide" role="radiogroup" aria-label="Card type">
                {Object.entries(GAME_NAMES).map(([g, name]) => (
                  <button key={g} type="button" role="radio" aria-checked={card.game === g}
                    className={card.game === g ? 'on' : ''} onClick={() => setGame(g)}>
                    {name}
                  </button>
                ))}
              </div>

              {pokemon ? (
                <>
                  <label className="wide">Card name *<input value={card.player} onChange={set('player')} required autoFocus placeholder="Charizard ex" /></label>
                  <label>Set<input value={card.set_name} onChange={set('set_name')} placeholder="Scarlet & Violet 151" /></label>
                  <label>Card #<input value={card.card_number} onChange={set('card_number')} placeholder="199/165" /></label>
                  <label>Variant<input value={card.parallel} onChange={set('parallel')} placeholder="Holo" list="pkmn-variants" /></label>
                  <label>Rarity<input value={card.rarity} onChange={set('rarity')} placeholder="Special Illustration Rare" list="pkmn-rarities" /></label>
                  <label>Language<input value={card.language} onChange={set('language')} placeholder="English" list="pkmn-languages" /></label>
                  <label>Year<input type="number" value={card.year} onChange={set('year')} placeholder="2023" /></label>
                  <label>Grade<input value={card.grade} onChange={set('grade')} placeholder="Raw / PSA 10" /></label>
                </>
              ) : (
                <>
                  <label className="wide">Player *<input value={card.player} onChange={set('player')} required autoFocus /></label>
                  <label>Year<input type="number" value={card.year} onChange={set('year')} placeholder="2024" /></label>
                  <label>Sport<input value={card.sport} onChange={set('sport')} placeholder="Baseball" list="sports" /></label>
                  <label>Brand<input value={card.brand} onChange={set('brand')} placeholder="Bowman" /></label>
                  <label>Set<input value={card.set_name} onChange={set('set_name')} placeholder="Chrome Prospects" /></label>
                  <label>Card #<input value={card.card_number} onChange={set('card_number')} placeholder="BCP-50" /></label>
                  <label>Parallel<input value={card.parallel} onChange={set('parallel')} placeholder="Purple Refractor" /></label>
                  <label>Serial #<input value={card.serial_number} onChange={set('serial_number')} placeholder="12/75" /></label>
                  <label>Grade<input value={card.grade} onChange={set('grade')} placeholder="Raw / PSA 10" /></label>
                </>
              )}
              <label>Quantity<input type="number" min="1" value={card.quantity} onChange={set('quantity')} /></label>
              <label>Location<input value={card.location} onChange={set('location')} placeholder="Box 12 / Binder A" /></label>
              <label>Paid ($)<input type="number" min="0" step="0.01" value={card.purchase_price} onChange={set('purchase_price')} /></label>
              <label>Current value ($)<input type="number" min="0" step="0.01" value={card.current_price} onChange={set('current_price')} /></label>
              <label className="check wide">
                <input type="checkbox" checked={card.personal_collection} onChange={set('personal_collection')} />
                Personal collection (not for sale, so no sell alerts)
              </label>
              {pokemon ? (
                <p className="muted small wide">Pokémon prices aren't checked automatically yet. Enter the value by hand.</p>
              ) : (
                <label>Alert at +%<input type="number" min="1" step="1" value={card.alert_threshold_pct} onChange={set('alert_threshold_pct')} placeholder="Default" /></label>
              )}
              <label className="wide">Notes<textarea rows="2" value={card.notes} onChange={set('notes')} /></label>
              <datalist id="sports">
                <option>Baseball</option><option>Basketball</option><option>Football</option>
                <option>Hockey</option><option>Soccer</option>
              </datalist>
              <datalist id="pkmn-variants">
                <option>Holo</option><option>Reverse Holo</option><option>Non-Holo</option>
                <option>1st Edition</option><option>Shadowless</option><option>Unlimited</option>
                <option>Poké Ball Reverse Holo</option><option>Master Ball Reverse Holo</option><option>Promo</option>
              </datalist>
              <datalist id="pkmn-rarities">
                <option>Common</option><option>Uncommon</option><option>Rare</option><option>Rare Holo</option>
                <option>Double Rare</option><option>Ultra Rare</option><option>Illustration Rare</option>
                <option>Special Illustration Rare</option><option>Hyper Rare</option><option>Secret Rare</option>
                <option>ACE SPEC Rare</option><option>Promo</option>
              </datalist>
              <datalist id="pkmn-languages">
                <option>English</option><option>Japanese</option><option>Korean</option>
                <option>Chinese</option><option>French</option><option>German</option>
                <option>Spanish</option><option>Italian</option><option>Portuguese</option>
              </datalist>
            </div>

            {error && <p className="error">{error}</p>}

            <div className="modal-actions">
              {cardId && <button type="button" className="danger" onClick={remove}>Delete</button>}
              <span className="spacer" />
              <button type="button" onClick={onClose}>Cancel</button>
              <button type="submit" className="primary" disabled={saving || preparing}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
