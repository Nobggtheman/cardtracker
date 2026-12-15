import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { BREAK_STATUS, money, when } from '../format.js';
import BreakManager from './BreakManager.jsx';
import NewBreakForm from './NewBreakForm.jsx';

// The shop's breaks: open and upcoming first, then finished and cancelled.
export default function BreaksPage({ onMessage }) {
  const [breaks, setBreaks] = useState(null);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);

  const refresh = useCallback(() => api.listBreaks().then(setBreaks).catch((e) => onMessage(e.message)), [onMessage]);
  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <>
      <section className="toolbar">
        <span className="muted spacer">Pick-your-team breaks. Customers reserve a team and pay at the shop.</span>
        <button className="primary" onClick={() => setCreating(true)}>+ New break</button>
      </section>

      {breaks === null ? (
        <p className="empty">Loading…</p>
      ) : breaks.length ? (
        <ul className="break-list">
          {breaks.map((b) => (
            <li key={b.id}>
              <button onClick={() => setOpenId(b.id)}>
                <span className="break-title">
                  <strong>{b.title}</strong>
                  <span className={`chip ${b.status}`}>{BREAK_STATUS[b.status]}</span>
                </span>
                <span className="muted small">
                  {[when(b.scheduled_at), b.product_name && `${b.box_count} × ${b.product_name}`].filter(Boolean).join(' · ')}
                </span>
                <span className="small">
                  {b.taken_count}/{b.spot_count} taken · {b.paid_count} paid ({money(b.paid_total)})
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">No breaks yet. Click “+ New break” to set one up.</p>
      )}

      {creating && (
        <NewBreakForm
          onClose={() => setCreating(false)}
          onCreated={(b) => {
            setCreating(false);
            onMessage(`Created ${b.title}.`);
            refresh();
            setOpenId(b.id);
          }}
        />
      )}
      {openId && <BreakManager breakId={openId} onClose={() => setOpenId(null)} onChanged={refresh} />}
    </>
  );
}
