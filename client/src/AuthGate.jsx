import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { disableNotifications } from './push.js';
import App from './App.jsx';
import CustomerHome from './components/CustomerHome.jsx';
import Login from './components/Login.jsx';

// Shows the sign-in (or first-time setup) screen until someone is signed in,
// then the app. Goes back to sign-in whenever the server says the session ended.
export default function AuthGate() {
  // undefined = still checking, null = signed out, object = signed in
  const [user, setUser] = useState(undefined);
  // From /api/auth/status: { needsSetup, shopSignup }
  const [status, setStatus] = useState({ needsSetup: false, shopSignup: false });
  const [error, setError] = useState('');

  const checkSession = useCallback(async () => {
    try {
      setUser(await api.me());
    } catch {
      try {
        setStatus(await api.authStatus());
        setUser(null);
      } catch (e) {
        setError(e.message);
      }
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  useEffect(() => {
    const onSignedOut = () => setUser(null);
    window.addEventListener('cardtracker:signed-out', onSignedOut);
    return () => window.removeEventListener('cardtracker:signed-out', onSignedOut);
  }, []);

  async function signOut() {
    await disableNotifications();
    await api.logout().catch(() => {});
    setStatus(await api.authStatus().catch(() => status));
    setUser(null);
  }

  if (user === undefined) {
    return <p className="empty">{error ? `Can't reach CardTracker: ${error}` : 'Loading…'}</p>;
  }
  if (!user) {
    return (
      <Login
        setup={status.needsSetup}
        shopSignup={status.shopSignup}
        onSignedIn={(u) => {
          setStatus((s) => ({ ...s, needsSetup: false }));
          setUser(u);
        }}
      />
    );
  }
  // Customers get their own page; the inventory is only for the shop.
  if (user.role === 'customer') return <CustomerHome user={user} onUserChange={setUser} onSignOut={signOut} />;
  return <App user={user} onSignOut={signOut} />;
}
