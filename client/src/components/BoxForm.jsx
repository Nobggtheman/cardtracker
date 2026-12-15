import { useEffect, useState } from 'react';
import { api } from '../api.js';
import PhotoPicker from './PhotoPicker.jsx';

const EMPTY = {
  name: '', product_type: '', year: '', sport: '', brand: '', price: '', cost: '',
  quantity: 1, description: '', visible: true,
};

// Add or edit a sealed box. `box` is the box being edited, or null for a new one.
export default function BoxForm({ box, onClose, onSaved }) {
  const [form, setForm] = useState(() =>
    box ? Object.fromEntries(Object.entries({ ...EMPTY, ...box }).map(([k, v]) => [k, v ?? ''])) : EMPTY,
  );
  const [photo, setPhoto] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const set = (field) => (e) =>
    setForm((f) => ({ ...f, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const fd = new FormData();
    for (const k of Object.keys(EMPTY)) fd.set(k, String(form[k] ?? ''));
    if (photo) fd.set('photo', photo);
    try {
      if (box) await api.updateBox(box.id, fd);
      else await api.createBox(fd);
      onSaved(box ? 'Box updated.' : `Added ${form.name}.`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete ${box.name}? This can't be undone.`)) return;
    try {
      await api.deleteBox(box.id);
      onSaved('Box deleted.');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <h2>{box ? 'Edit box' : 'Add box'}</h2>
          <button className="link" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <form onSubmit={submit} className="card-form">
          <div className="photo-col">
            <PhotoPicker current={box?.photo_url} onChange={setPhoto} onBusy={setPreparing} shape="box" />
          </div>

          <div className="fields">
            <label className="wide">Name *<input value={form.name} onChange={set('name')} required autoFocus placeholder="2025 Bowman Chrome Baseball Hobby Box" /></label>
            <label>Type<input value={form.product_type} onChange={set('product_type')} list="box-types" placeholder="Hobby box" /></label>
            <label>Year<input type="number" value={form.year} onChange={set('year')} placeholder="2025" /></label>
            <label>Sport<input value={form.sport} onChange={set('sport')} list="box-sports" placeholder="Baseball" /></label>
            <label>Brand<input value={form.brand} onChange={set('brand')} placeholder="Topps" /></label>
            <label>Price ($)<input type="number" min="0" step="0.01" value={form.price} onChange={set('price')} /></label>
            <label>In stock<input type="number" min="0" step="1" value={form.quantity} onChange={set('quantity')} /></label>
            <label>You paid ($)<input type="number" min="0" step="0.01" value={form.cost} onChange={set('cost')} placeholder="Private" /></label>
            <label className="wide">Description<textarea rows="3" value={form.description} onChange={set('description')} placeholder="What's inside, autos per box, chase cards…" /></label>
            <label className="check wide">
              <input type="checkbox" checked={form.visible} onChange={set('visible')} />
              Show to customers
            </label>
            <p className="muted small wide">Customers see the price, stock and description. They never see what you paid.</p>
            <datalist id="box-types">
              <option>Hobby box</option><option>Jumbo box</option><option>Blaster</option><option>Mega box</option>
              <option>Hanger</option><option>Value pack</option><option>Pack</option><option>Case</option>
            </datalist>
            <datalist id="box-sports">
              <option>Baseball</option><option>Basketball</option><option>Football</option>
              <option>Hockey</option><option>Soccer</option>
            </datalist>
          </div>

          {error && <p className="error">{error}</p>}
          <div className="modal-actions">
            {box && <button type="button" className="danger" onClick={remove}>Delete</button>}
            <span className="spacer" />
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="primary" disabled={saving || preparing}>{saving ? 'Saving…' : 'Save'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
