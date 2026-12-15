import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { TEAMS } from '../teams.js';

// Create a pick-your-team break. Prices can be fine-tuned per team afterwards.
export default function NewBreakForm({ onClose, onCreated }) {
  const [form, setForm] = useState({
    title: '', sport: 'Baseball', product_id: '', box_count: 1, scheduled_at: '',
    price: '', teams: TEAMS.Baseball.join('\n'), description: '',
  });
  const [boxes, setBoxes] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.listBoxes().then((list) => setBoxes(list.filter((b) => b.quantity > 0))).catch(() => {});
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  // Picking a sport fills in its teams (you can still edit them).
  function setSport(e) {
    const sport = e.target.value;
    setForm((f) => ({ ...f, sport, teams: TEAMS[sport] ? TEAMS[sport].join('\n') : '' }));
  }

  // Picking a box suggests a title from it.
  function setBox(e) {
    const box = boxes.find((b) => String(b.id) === e.target.value);
    setForm((f) => ({ ...f, product_id: e.target.value, title: f.title || (box ? `${box.name} PYT` : '') }));
  }

  const teams = form.teams.split('\n').map((t) => t.trim()).filter(Boolean);
  const box = boxes.find((b) => String(b.id) === String(form.product_id));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const created = await api.createBreak({
        title: form.title,
        sport: form.sport === 'Other' ? null : form.sport,
        product_id: form.product_id || null,
        box_count: form.box_count,
        scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
        description: form.description,
        spots: teams.map((team) => ({ team, price: form.price })),
      });
      onCreated(created);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal narrow" role="dialog" aria-modal="true">
        <div className="modal-head">
          <h2>New pick-your-team break</h2>
          <button className="link" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <form className="fields stack" onSubmit={submit}>
          <label className="wide">
            Box being opened
            <select value={form.product_id} onChange={setBox}>
              <option value="">None / not from stock</option>
              {boxes.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.quantity} in stock)</option>)}
            </select>
          </label>
          {box && (
            <label>
              How many boxes
              <input type="number" min="1" max={box.quantity} value={form.box_count} onChange={set('box_count')} />
              <span className="small">These come out of stock now and go back if you cancel.</span>
            </label>
          )}
          <label className="wide">Title *<input value={form.title} onChange={set('title')} required placeholder="Bowman Chrome 2-box PYT" /></label>
          <label>
            Sport
            <select value={form.sport} onChange={setSport}>
              {Object.keys(TEAMS).map((s) => <option key={s}>{s}</option>)}
              <option>Other</option>
            </select>
          </label>
          <label>When<input type="datetime-local" value={form.scheduled_at} onChange={set('scheduled_at')} /></label>
          <label>
            Price per team ($)
            <input type="number" min="0" step="0.01" value={form.price} onChange={set('price')} />
            <span className="small">Same for every team to start. Change any team's price on the next screen.</span>
          </label>
          <label className="wide">
            Teams ({teams.length}), one per line
            <textarea rows="8" value={form.teams} onChange={set('teams')} />
          </label>
          <label className="wide">
            Rules shown to customers
            <textarea rows="3" value={form.description} onChange={set('description')} placeholder="Base, parallels and hits go to the team. Pickup in store or shipping $5." />
          </label>
          {error && <p className="error wide">{error}</p>}
          <div className="modal-actions">
            <span className="spacer" />
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="primary" disabled={saving || !teams.length}>{saving ? 'Creating…' : `Create break (${teams.length} teams)`}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
