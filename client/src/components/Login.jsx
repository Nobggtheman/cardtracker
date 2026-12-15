import { useEffect, useState } from 'react';
import { api } from '../api.js';

// The sign-in screen, with three modes:
//   'signin'  — email and password
//   'signup'  — "Create account", as a customer of a shop or as a new shop
//   setup     — the one-time screen that creates the first shop and its owner
export default function Login({ setup, shopSignup, onSignedIn }) {
  const [mode, setMode] = useState('signin');
  const [kind, setKind] = useState('customer'); // signup: 'customer' | 'shop'
  const [shops, setShops] = useState([]);
  const [form, setForm] = useState({ shopName: '', shopId: '', inviteCode: '', email: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const creating = setup || mode === 'signup';
  const newShop = setup || (mode === 'signup' && kind === 'shop');

  // Load the shops a customer can join; pick it automatically when there's only one.
  useEffect(() => {
    if (mode !== 'signup') return;
    api.shops().then((list) => {
      setShops(list);
      if (list.length === 1) setForm((f) => ({ ...f, shopId: String(list[0].id) }));
    }).catch((e) => setError(e.message));
  }, [mode]);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  function switchMode(next) {
    setMode(next);
    setError('');
    setForm((f) => ({ ...f, password: '', confirm: '' }));
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (creating && form.password !== form.confirm) return setError("The passwords don't match");
    setBusy(true);
    const account = { email: form.email, password: form.password };
    try {
      let user;
      if (setup) user = await api.setup({ ...account, shopName: form.shopName });
      else if (mode === 'signin') user = await api.login(account);
      else if (kind === 'customer') user = await api.signup({ ...account, type: 'customer', shopId: form.shopId });
      else user = await api.signup({ ...account, type: 'shop', shopName: form.shopName, inviteCode: form.inviteCode });
      onSignedIn(user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="login-box" onSubmit={submit}>
        <h1>CardTracker</h1>
        {setup && <p className="muted">Create your shop's account. Any cards you've already logged will be moved into it.</p>}
        {!setup && mode === 'signin' && <p className="muted">Sign in to your account.</p>}

        {!setup && mode === 'signup' && (
          <div className="choice" role="radiogroup" aria-label="Account type">
            <button type="button" role="radio" aria-checked={kind === 'customer'} className={kind === 'customer' ? 'on' : ''} onClick={() => setKind('customer')}>
              I'm a customer
            </button>
            <button type="button" role="radio" aria-checked={kind === 'shop'} className={kind === 'shop' ? 'on' : ''} onClick={() => setKind('shop')}>
              I run a shop
            </button>
          </div>
        )}

        {mode === 'signup' && kind === 'customer' && !setup && (
          shops.length === 1 ? (
            <p className="muted">Joining <b>{shops[0].name}</b></p>
          ) : (
            <label>
              Shop
              <select value={form.shopId} onChange={set('shopId')} required>
                <option value="">Choose a shop…</option>
                {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          )
        )}

        {mode === 'signup' && kind === 'shop' && !setup && !shopSignup ? (
          <p className="muted">New shops can't sign up here yet. Contact CardTracker to get set up.</p>
        ) : (
          <>
            {newShop && (
              <label>
                Shop name
                <input value={form.shopName} onChange={set('shopName')} required autoFocus placeholder="Lone Star Cards" />
              </label>
            )}
            {newShop && !setup && (
              <label>
                Invite code
                <input value={form.inviteCode} onChange={set('inviteCode')} required autoComplete="off" />
              </label>
            )}
            <label>
              Email
              <input type="email" value={form.email} onChange={set('email')} required autoFocus={!newShop} autoComplete="username" />
            </label>
            <label>
              Password
              <input
                type="password"
                value={form.password}
                onChange={set('password')}
                required
                minLength={creating ? 10 : undefined}
                autoComplete={creating ? 'new-password' : 'current-password'}
              />
            </label>
            {creating && (
              <label>
                Confirm password
                <input type="password" value={form.confirm} onChange={set('confirm')} required autoComplete="new-password" />
                <span className="muted small">At least 10 characters.</span>
              </label>
            )}

            {error && <p className="error">{error}</p>}
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Please wait…' : setup ? 'Create shop account' : mode === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          </>
        )}

        {!setup && (
          <p className="switch">
            {mode === 'signin' ? (
              <>New here? <button type="button" className="link" onClick={() => switchMode('signup')}>Create account</button></>
            ) : (
              <>Already have an account? <button type="button" className="link" onClick={() => switchMode('signin')}>Sign in</button></>
            )}
          </p>
        )}
      </form>
    </div>
  );
}
