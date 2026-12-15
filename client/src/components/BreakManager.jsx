import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { BREAK_STATUS, money, when } from '../format.js';

// The shop's view of one break: change its status, adjust team prices, and
// mark each team paid, give it to a walk-in, or release it.
export default function BreakManager({ breakId, onClose, onChanged }) {
  const [brk, setBrk] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getBreak(breakId).then(setBrk).catch((e) => setError(e.message));
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [breakId, onClose]);

  async function run(promise) {
    setError('');
    try {
      setBrk(await promise);
      onChanged();
    } catch (e) {
      setError(e.message);
    }
  }

  function setStatus(status) {
    if (status === 'cancelled' && !confirm(`Cancel this break? ${brk.box_count ? `The ${brk.box_count} box(es) go back into stock. ` : ''}This can't be undone.`)) return;
    run(api.updateBreak(brk.id, { status }));
  }

  function spotAction(spot, action) {
    if (action === 'walk_in') {
      const name = prompt(`Who is buying ${spot.team}?`);
      if (!name?.trim()) return;
      return run(api.updateSpot(brk.id, spot.id, { action, name }));
    }
    if (action === 'release' && !confirm(`Release ${spot.team}${spot.status === 'paid' ? ' (marked paid)' : ''}? It becomes open again.`)) return;
    run(api.updateSpot(brk.id, spot.id, { action }));
  }

  function savePrice(spot, value) {
    if (String(spot.price ?? '') === value) return;
    run(api.updateSpot(brk.id, spot.id, { price: value }));
  }

  if (!brk) {
    return (
      <div className="overlay"><div className="modal narrow"><p className="muted">{error || 'Loading…'}</p></div></div>
    );
  }

  const holder = (s) => s.customer_email || s.walk_in_name || '';
  const editable = brk.status !== 'cancelled';

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal narrow" role="dialog" aria-modal="true">
        <div className="modal-head">
          <h2>{brk.title}</h2>
          <button className="link" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="muted small">
          {[when(brk.scheduled_at), brk.product_name && `${brk.box_count} × ${brk.product_name}`].filter(Boolean).join(' · ')}
        </p>

        <div className="status-row">
          {['open', 'closed', 'done'].map((s) => (
            <button key={s} className={brk.status === s ? 'on' : ''} disabled={!editable} onClick={() => setStatus(s)}>
              {BREAK_STATUS[s]}
            </button>
          ))}
          {editable ? (
            <button className="danger" onClick={() => setStatus('cancelled')}>Cancel break</button>
          ) : (
            <span className="chip cancelled">Cancelled</span>
          )}
        </div>
        <p className="muted small">
          Open: customers can reserve. Closed: no new reservations. Done: the boxes are opened.
        </p>

        <div className="break-totals">
          <span><b>{brk.taken_count}</b>/{brk.spot_count} teams taken</span>
          <span><b>{brk.paid_count}</b> paid · {money(brk.paid_total)}</span>
          <span>All sold: {money(brk.full_total)}</span>
        </div>

        {error && <p className="error">{error}</p>}

        <ul className="spots">
          {brk.spots.map((s) => (
            <li key={s.id} className={s.status}>
              <div className="spot-main">
                <strong>{s.team}</strong>
                <span className="muted small">
                  {s.status === 'open' ? 'Open' : `${holder(s)} · ${s.status === 'paid' ? 'Paid' : 'Reserved, not paid'}`}
                </span>
              </div>
              <label className="spot-price">
                $
                <input
                  type="number" min="0" step="0.01" defaultValue={s.price ?? ''} disabled={!editable}
                  onBlur={(e) => savePrice(s, e.target.value)}
                  aria-label={`${s.team} price`}
                />
              </label>
              {editable && (
                <div className="spot-actions">
                  {s.status === 'open' && <button onClick={() => spotAction(s, 'walk_in')}>Walk-in</button>}
                  {s.status === 'reserved' && <button className="primary" onClick={() => spotAction(s, 'paid')}>Paid</button>}
                  {s.status === 'paid' && <button onClick={() => spotAction(s, 'unpaid')}>Unpaid</button>}
                  {s.status !== 'open' && <button className="link" onClick={() => spotAction(s, 'release')}>Release</button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
