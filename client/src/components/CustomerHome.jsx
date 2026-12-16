import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { cardTitle, cardVariant, money } from '../format.js';
import BoxTile from './BoxTile.jsx';
import CustomerBreaks from './CustomerBreaks.jsx';

// What a customer sees: a menu to switch shops, and the current shop's cards
// to browse. The server sends no prices or storage locations, so none can show here.
export default function CustomerHome({ user, onUserChange, onSignOut }) {
  const [shops, setShops] = useState([]);
  const [view, setView] = useState('cards'); // 'cards' | 'boxes' | 'breaks'
  const [cards, setCards] = useState(null); // null while loading
  const [boxes, setBoxes] = useState(null);
  const [openBox, setOpenBox] = useState(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('newest');
  const [game, setGame] = useState(''); // '' = all, 'sports', 'pokemon'
  const [open, setOpen] = useState(null); // the card shown large
  const [error, setError] = useState('');

  // Reload after each switch, so a newly joined shop moves into "Your shops".
  useEffect(() => {
    api.shops().then(setShops).catch((e) => setError(e.message));
  }, [user.shop_id]);

  // Search as you type, waiting for a short pause between keystrokes.
  useEffect(() => {
    const t = setTimeout(() => {
      api.catalog({ q, sort, game }).then(setCards).catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [q, sort, game, user.shop_id]);

  useEffect(() => {
    if (view !== 'boxes') return;
    api.catalogBoxes().then(setBoxes).catch((e) => setError(e.message));
  }, [view, user.shop_id]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(null);
      setOpenBox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function switchShop(e) {
    setError('');
    setCards(null);
    setBoxes(null);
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

      <nav className="tabs">
        <button className={view === 'cards' ? 'on' : ''} onClick={() => setView('cards')}>Cards</button>
        <button className={view === 'boxes' ? 'on' : ''} onClick={() => setView('boxes')}>Sealed boxes</button>
        <button className={view === 'breaks' ? 'on' : ''} onClick={() => setView('breaks')}>Breaks</button>
      </nav>

      {error && <p className="error">{error}</p>}

      {view === 'breaks' ? (
        <CustomerBreaks user={user} />
      ) : view === 'boxes' ? (
        boxes === null ? (
          <p className="empty">Loading…</p>
        ) : boxes.length ? (
          <section className="grid">
            {boxes.map((b) => <BoxTile key={b.id} box={b} onClick={() => setOpenBox(b)} />)}
          </section>
        ) : (
          <p className="empty">{user.shop_name} hasn't listed any sealed boxes yet.</p>
        )
      ) : (
      <>
      <section className="toolbar">
        <input
          type="search"
          className="search"
          placeholder="Search name, set, parallel…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select value={game} onChange={(e) => setGame(e.target.value)} aria-label="Card type">
          <option value="">Sports + Pokémon</option>
          <option value="sports">Sports</option>
          <option value="pokemon">Pokémon</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="newest">Newest</option>
          <option value="player">Name A–Z</option>
          <option value="year">Year</option>
        </select>
      </section>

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
      </>
      )}

      {openBox && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setOpenBox(null)}>
          <div className="modal card-view" role="dialog" aria-modal="true" aria-label={openBox.name}>
            <div className="modal-head">
              <h2>{openBox.name}</h2>
              <button className="link" onClick={() => setOpenBox(null)} aria-label="Close">✕</button>
            </div>
            {openBox.photo_url && <img src={openBox.photo_url} alt={openBox.name} />}
            <dl>
              {[
                ['Price', money(openBox.price)],
                ['Stock', openBox.quantity > 0 ? `${openBox.quantity} available` : 'Sold out'],
                ['Type', openBox.product_type],
                ['Year', openBox.year],
                ['Brand', openBox.brand],
                ['Sport', openBox.sport],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                ))}
            </dl>
            {openBox.description && <p className="description">{openBox.description}</p>}
            <p className="muted small">Visit {user.shop_name} to buy.</p>
          </div>
        </div>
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
                ['Type', open.game === 'pokemon' ? 'Pokémon' : null],
                ['Card', cardTitle(open)],
                // Pokémon card numbers are already in the "Card" line.
                ['Card #', open.game === 'pokemon' ? null : open.card_number],
                [open.game === 'pokemon' ? 'Variant' : 'Parallel', open.parallel],
                ['Rarity', open.rarity],
                ['Language', open.language],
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
