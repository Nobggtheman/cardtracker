import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { cardTitle, cardVariant } from '../format.js';

// What a customer sees: a menu to switch shops, and the current shop's cards
// to browse. The server sends no prices or storage locations, so none can show here.
export default function CustomerHome({ user, onUserChange, onSignOut }) {
  const [shops, setShops] = useState([]);
  const [cards, setCards] = useState(null); // null while loading
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('newest');
  const [open, setOpen] = useState(null); // the card shown large
  const [error, setError] = useState('');

  // Reload after each switch, so a newly joined shop moves into "Your shops".
  useEffect(() => {
    api.shops().then(setShops).catch((e) => setError(e.message));
  }, [user.shop_id]);

  // Search as you type, waiting for a short pause between keystrokes.
  useEffect(() => {
    const t = setTimeout(() => {
      api.catalog({ q, sort }).then(setCards).catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [q, sort, user.shop_id]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function switchShop(e) {
    setError('');
    setCards(null);
    setQ('');
    try {
      onUserChange(await api.switchShop(e.target.value));
    } catch (err) {
      setError(err.message);
    }
  }

  const joined = shops.filter((s) => s.joined);
  const others = shops.filter((s) => !s.joined);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <h1>{user.shop_name}</h1>
          <span className="muted small">Signed in as {user.email}</span>
        </div>
        <div className="topbar-actions">
          {shops.length > 1 && (
            <select value={user.shop_id} onChange={switchShop} aria-label="Shop">
              {joined.length > 0 && (
                <optgroup label="Your shops">
                  {joined.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              )}
              {others.length > 0 && (
                <optgroup label="Other shops">
                  {others.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              )}
            </select>
          )}
          <button className="link" onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      <section className="toolbar">
        <input
          type="search"
          className="search"
          placeholder="Search player, set, parallel…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="newest">Newest</option>
          <option value="player">Player A–Z</option>
          <option value="year">Year</option>
        </select>
      </section>

      {error && <p className="error">{error}</p>}

      {cards === null ? (
        <p className="empty">Loading…</p>
      ) : cards.length ? (
        <section className="grid">
          {cards.map((c) => (
            <button key={c.id} className="tile" onClick={() => setOpen(c)}>
              <div className="tile-photo">
                {c.photo_url ? <img src={c.photo_url} alt={c.player} loading="lazy" /> : <span>No photo</span>}
              </div>
              <div className="tile-body">
                <strong>{c.player}</strong>
                <span className="muted">{cardTitle(c)}</span>
                {cardVariant(c) && <span className="variant">{cardVariant(c)}</span>}
              </div>
            </button>
          ))}
        </section>
      ) : (
        <p className="empty">{q ? `No cards match “${q}”.` : `${user.shop_name} hasn't listed any cards yet.`}</p>
      )}

      {open && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setOpen(null)}>
          <div className="modal card-view" role="dialog" aria-modal="true" aria-label={open.player}>
            <div className="modal-head">
              <h2>{open.player}</h2>
              <button className="link" onClick={() => setOpen(null)} aria-label="Close">✕</button>
            </div>
            {open.photo_url && <img src={open.photo_url} alt={open.player} />}
            <dl>
              {[
                ['Card', cardTitle(open)],
                ['Card #', open.card_number],
                ['Parallel', open.parallel],
                ['Serial #', open.serial_number],
                ['Grade', open.grade],
                ['Sport', open.sport],
                ['In stock', open.quantity > 1 ? open.quantity : null],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                ))}
            </dl>
            <p className="muted small">Ask {user.shop_name} about this card.</p>
          </div>
        </div>
      )}
    </div>
  );
}
