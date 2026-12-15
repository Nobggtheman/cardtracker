// Server side of push notifications: sends a message to the browsers that
// have subscribed (see client/src/push.js).
import webpush from 'web-push';
import { query } from './db.js';
import { SHOP_ROLES } from './auth.js';

// Push only works once the VAPID keys are in server/.env (generate them with `npm run vapid`).
export const pushEnabled = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

if (pushEnabled) {
  // The keys prove to browser push services that messages really come from this server.
  // The subject is a contact address the push services can use if something goes wrong.
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
}

// Sends `payload` ({ title, body, url }) to every browser of the shop's owner and staff.
export async function notifyShop(shopId, payload) {
  if (!pushEnabled) return 0;
  const { rows } = await query(
    `SELECT p.id, p.endpoint, p.keys FROM push_subscriptions p
     JOIN users u ON u.id = p.user_id
     WHERE u.shop_id = $1 AND u.role = ANY($2)`,
    [shopId, SHOP_ROLES],
  );
  return send(rows, payload);
}

// Sends `payload` to every browser one user has signed up for alerts on.
export async function notifyUser(userId, payload) {
  if (!pushEnabled) return 0;
  const { rows } = await query('SELECT id, endpoint, keys FROM push_subscriptions WHERE user_id = $1', [userId]);
  return send(rows, payload);
}

// Delivers to each subscription in parallel. Returns how many were delivered.
async function send(subscriptions, payload) {
  let sent = 0;
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload));
        sent++;
      } catch (err) {
        // The browser unsubscribed or the subscription expired.
        if (err.statusCode === 404 || err.statusCode === 410) {
          await query('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]);
        } else {
          console.error('Push failed:', err.message);
        }
      }
    }),
  );
  return sent;
}
