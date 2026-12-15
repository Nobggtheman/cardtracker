import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, when } from '../format.js';

// A customer's Breaks tab: the shop's open and upcoming breaks. Tap one to see
// its teams and reserve one (paid for at the shop).
export default function CustomerBreaks({ user }) {
  const [breaks, setBreaks] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(null); // spot id being reserved/cancelled
  const [error, setError] = useState('');

  useEffect(() => {
    setBreaks(null);
    api.catalogBreaks().then(setBreaks).catch((e) => setError(e.message));
  }, [user.shop_id]);

  const open = breaks?.find((b) => b.id === openId);

  // Replace one break in the list with the server's latest copy of it.
  const update = (brk) => brk && setBreaks((list) => list.map((b) => (b.id === brk.id ? brk : b)));

  async function act(spot, kind) {
    const msg = kind === 'reserve'
      ? `Reserve ${spot.team}${spot.price != null ? ` for ${money(spot.price)}` : ''}? You pay at ${user.shop_name}.`
      : `Give back ${spot.team}?`;
    if (!confirm(msg)) return;
    setBusy(spot.id);
    setError('');
    try {
      update(await (kind === 'reserve' ? api.reserveSpot(open.id, spot.id) : api.cancelSpot(open.id, spot.id)));
    } catch (e) {
      setError(e.message);
      // Someone else may have taken it: reload to show the latest.
      api.catalogBreaks().then(setBreaks).catch(() => {});
    } finally {
      setBusy(null);
    }
  }

  if (breaks === null) return <p className="empty">{error || 'Loading…'}</p>;
  if (!breaks.length) return <p className="empty">{user.shop_name} has no breaks open right now.</p>;

  return (
    <>
      <ul className="break-list">
        {breaks.map((b) => {
          const left = b.spots.filter((s) => !s.taken).length;
          const mine = b.spots.filter((s) => s.mine);
          return (
            <li key={b.id}>
              <button onClick={() => setOpenId(b.id)}>
                <span className="break-title">
                  <strong>{b.title}</strong>
                  {b.status === 'closed' && <span className="chip closed">Closed</span>}
                </span>
                <span className="muted small">{[when(b.scheduled_at), b.product_name].filter(Boolean).join(' · ')}</span>
                <span className="small">
                  {left} of {b.spots.length} teams left
                  {mine.length > 0 && <b> · Yours: {mine.map((s) => s.team).join(', ')}</b>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {open && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setOpenId(null)}>
          <div className="modal narrow" role="dialog" aria-modal="true" aria-label={open.title}>
            <div className="modal-head">
              <h2>{open.title}</h2>
              <button className="link" onClick={() => setOpenId(null)} aria-label="Close">✕</button>
            </div>
            {open.photo_url && <img className="break-photo" src={open.photo_url} alt={open.product_name || ''} />}
            <p className="muted small">
              {[when(open.scheduled_at), open.product_name && `${open.box_count} × ${open.product_name}`].filter(Boolean).join(' · ')}
            </p>
            {open.description && <p className="description">{open.description}</p>}
            <p className="small">
              {open.status === 'open'
                ? `Pick your team. You pay at ${user.shop_name}; you can give a team back until you've paid.`
                : 'This break is closed to new reservations.'}
            </p>
            {error && <p className="error">{error}</p>}
            <ul className="spots">
              {open.spots.map((s) => (
                <li key={s.id} className={s.mine ? 'mine' : s.taken ? 'taken' : ''}>
                  <div className="spot-main">
                    <strong>{s.team}</strong>
                    {s.mine && <span className="small">{s.paid ? 'Yours · paid' : `Yours · pay at ${user.shop_name}`}</span>}
                  </div>
                  <span className="price">{money(s.price)}</span>
                  <div className="spot-actions">
                    {s.mine ? (
                      !s.paid && open.status === 'open' && (
                        <button className="link" disabled={busy === s.id} onClick={() => act(s, 'cancel')}>Give back</button>
                      )
                    ) : s.taken ? (
                      <span className="muted small">Taken</span>
                    ) : (
                      open.status === 'open' && (
                        <button className="primary" disabled={busy === s.id} onClick={() => act(s, 'reserve')}>Reserve</button>
                      )
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
