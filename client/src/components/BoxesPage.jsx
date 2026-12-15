import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { money } from '../format.js';
import BoxForm from './BoxForm.jsx';
import BoxTile from './BoxTile.jsx';

// The shop's sealed boxes: add, edit, restock, hide from customers.
export default function BoxesPage({ onMessage }) {
  const [boxes, setBoxes] = useState(null);
  const [editing, setEditing] = useState(null); // null | 'new' | box

  const refresh = useCallback(() => api.listBoxes().then(setBoxes).catch((e) => onMessage(e.message)), [onMessage]);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const inStock = boxes?.filter((b) => b.quantity > 0) || [];
  const stockValue = inStock.reduce((sum, b) => sum + b.quantity * (b.price || 0), 0);

  return (
    <>
      <section className="toolbar">
        <span className="muted spacer">
          {boxes && `${inStock.length} of ${boxes.length} boxes in stock · ${money(stockValue)} at your prices`}
        </span>
        <button className="primary" onClick={() => setEditing('new')}>+ Add box</button>
      </section>

      {boxes === null ? (
        <p className="empty">Loading…</p>
      ) : boxes.length ? (
        <section className="grid">
          {boxes.map((b) => <BoxTile key={b.id} box={b} onClick={() => setEditing(b)} showHidden />)}
        </section>
      ) : (
        <p className="empty">No boxes yet. Click “+ Add box” to list your first one.</p>
      )}

      {editing && (
        <BoxForm
          box={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            onMessage(msg);
            refresh();
          }}
        />
      )}
    </>
  );
}
