// /api/push routes: let browsers sign up for push notifications.
import { Router } from 'express';
import { query } from '../db.js';
import { notifyUser, pushEnabled } from '../push.js';

const router = Router();

// GET /api/push/public-key — the VAPID public key a browser needs to subscribe.
router.get('/public-key', (req, res) => {
  if (!pushEnabled) return res.status(503).json({ error: 'Push is not configured. Run "npm run vapid" and add the keys to server/.env' });
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
});

// POST /api/push/subscribe — save a browser's push subscription for the signed-in user.
router.post('/subscribe', async (req, res) => {
  const { endpoint, keys } = req.body || {};
  if (!endpoint || !keys?.p256dh || !keys?.auth) return res.status(400).json({ error: 'Invalid subscription' });
  // The endpoint identifies the browser; if it subscribes again (perhaps signed in
  // as someone else), update its keys and owner.
  await query(
    `INSERT INTO push_subscriptions (endpoint, keys, user_id) VALUES ($1, $2, $3)
     ON CONFLICT (endpoint) DO UPDATE SET keys = EXCLUDED.keys, user_id = EXCLUDED.user_id`,
    [endpoint, keys, req.user.id],
  );
  res.status(201).json({ ok: true });
});

// POST /api/push/unsubscribe — stop alerts to this browser (used when signing out,
// so a shared counter device stops getting your alerts).
router.post('/unsubscribe', async (req, res) => {
  const endpoint = req.body?.endpoint;
  if (endpoint) await query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2', [endpoint, req.user.id]);
  res.status(204).end();
});

// POST /api/push/test — send a test notification to the signed-in user's browsers.
router.post('/test', async (req, res) => {
  const sent = await notifyUser(req.user.id, { title: 'CardTracker', body: 'Notifications are working.', url: '/' });
  res.json({ sent });
});

export default router;
