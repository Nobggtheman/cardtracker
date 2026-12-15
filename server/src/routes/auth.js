// /api/auth routes: first-time setup, sign in, sign out, and who am I.
import crypto from 'node:crypto';
import { Router } from 'express';
import { query, withTransaction } from '../db.js';
import {
  burnPasswordCheck, endSession, hashPassword, isEmail, normalizeEmail,
  requireRole, startSession, validatePassword, verifyPassword,
} from '../auth.js';

const router = Router();

// Failed sign-ins per IP address. After 10 failures in 15 minutes, that address
// has to wait, which stops someone guessing passwords quickly.
const MAX_FAILS = 10;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const fails = new Map(); // ip -> { count, since }

function tooManyFails(ip) {
  const f = fails.get(ip);
  if (f && Date.now() - f.since > FAIL_WINDOW_MS) fails.delete(ip);
  return (fails.get(ip)?.count || 0) >= MAX_FAILS;
}
function recordFail(ip) {
  const f = fails.get(ip) || { count: 0, since: Date.now() };
  f.count++;
  fails.set(ip, f);
}

// New accounts per IP address: at most 20 an hour, to slow down bots.
const SIGNUPS_PER_HOUR = 20;
const signups = new Map(); // ip -> { count, since }
function tooManySignups(ip) {
  const s = signups.get(ip);
  if (!s || Date.now() - s.since > 60 * 60 * 1000) {
    signups.set(ip, { count: 1, since: Date.now() });
    return false;
  }
  return ++s.count > SIGNUPS_PER_HOUR;
}

// Checks the invite code a new shop must enter (SHOP_INVITE_CODE in server/.env).
// With no code set, new shops can't sign up at all.
function inviteCodeOk(code) {
  const expected = process.env.SHOP_INVITE_CODE;
  if (!expected) return false;
  const hash = (v) => crypto.createHash('sha256').update(String(v)).digest();
  return crypto.timingSafeEqual(hash(code), hash(expected));
}

// Reads and checks the email and password every new account needs.
// Returns { email, password } or { error }.
function accountFields(body) {
  const email = normalizeEmail(body?.email);
  const password = body?.password;
  if (!isEmail(email)) return { error: 'Enter a valid email address' };
  const bad = validatePassword(password);
  if (bad) return { error: bad };
  return { email, password };
}

// Inserts a user and signs them in. Returns null if the email is taken.
async function createUser(db, res, { shopId, email, passwordHash, role }) {
  const { rows } = await db.query(
    `INSERT INTO users (shop_id, email, password_hash, role) VALUES ($1, $2, $3, $4)
     ON CONFLICT ((lower(email))) DO NOTHING
     RETURNING id, email, role, shop_id`,
    [shopId, email, passwordHash, role],
  );
  if (!rows.length) return null;
  await startSession(res, rows[0].id, db);
  return rows[0];
}

const publicUser = (u) => ({ id: u.id, email: u.email, role: u.role, shop_id: u.shop_id, shop_name: u.shop_name });

// GET /api/auth/status — whether the first account still needs to be created.
// Also says whether new shops can sign up (an invite code is set).
router.get('/status', async (req, res) => {
  const { rows } = await query('SELECT EXISTS (SELECT 1 FROM users) AS has_users');
  res.json({ needsSetup: !rows[0].has_users, shopSignup: Boolean(process.env.SHOP_INVITE_CODE) });
});

// GET /api/auth/shops — every shop, for the sign-up form and the customer's
// shop menu. For a signed-in customer, `joined` marks the shops they belong to.
router.get('/shops', async (req, res) => {
  const customerId = req.user?.role === 'customer' ? req.user.id : null;
  const { rows } = await query(
    `SELECT s.id, s.name, (sc.user_id IS NOT NULL) AS joined
     FROM shops s
     LEFT JOIN shop_customers sc ON sc.shop_id = s.id AND sc.user_id = $1
     ORDER BY s.name`,
    [customerId],
  );
  res.json(rows);
});

// POST /api/auth/switch-shop { shopId } — a customer moves to another shop.
// Joins that shop if they haven't yet; the choice is remembered on every device.
router.post('/switch-shop', requireRole('customer'), async (req, res) => {
  const { rows: [shop] } = await query('SELECT id, name FROM shops WHERE id = $1', [Number(req.body?.shopId) || 0]);
  if (!shop) return res.status(404).json({ error: 'Shop not found' });
  await withTransaction(async (db) => {
    await db.query('INSERT INTO shop_customers (user_id, shop_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.user.id, shop.id]);
    await db.query('UPDATE users SET shop_id = $2 WHERE id = $1', [req.user.id, shop.id]);
  });
  res.json(publicUser({ ...req.user, shop_id: shop.id, shop_name: shop.name }));
});

// GET /api/auth/me — the signed-in user, or 401.
router.get('/me', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Please sign in' });
  res.json(publicUser(req.user));
});

// POST /api/auth/setup — creates the shop and its owner account. Only works
// while there are no accounts at all. Every existing card is moved into the new shop.
router.post('/setup', async (req, res) => {
  const shopName = String(req.body?.shopName || '').trim();
  if (!shopName || shopName.length > 100) return res.status(400).json({ error: 'Enter your shop name' });
  const { email, password, error } = accountFields(req.body);
  if (error) return res.status(400).json({ error });

  const passwordHash = await hashPassword(password);
  const user = await withTransaction(async (db) => {
    // Lock so two setup requests at the same moment can't both succeed.
    await db.query('LOCK TABLE users IN EXCLUSIVE MODE');
    const { rows: existing } = await db.query('SELECT 1 FROM users LIMIT 1');
    if (existing.length) return null;
    const { rows: [shop] } = await db.query('INSERT INTO shops (name) VALUES ($1) RETURNING id, name', [shopName]);
    const { rows: [u] } = await db.query(
      `INSERT INTO users (shop_id, email, password_hash, role) VALUES ($1, $2, $3, 'owner')
       RETURNING id, email, role, shop_id`,
      [shop.id, email, passwordHash],
    );
    // Claim the cards and alert subscriptions created before logins existed.
    await db.query('UPDATE cards SET shop_id = $1 WHERE shop_id IS NULL', [shop.id]);
    await db.query('UPDATE push_subscriptions SET user_id = $1 WHERE user_id IS NULL', [u.id]);
    await startSession(res, u.id, db);
    return { ...u, shop_name: shop.name };
  });
  if (!user) return res.status(409).json({ error: 'This CardTracker is already set up. Sign in instead.' });
  res.status(201).json(publicUser(user));
});

// POST /api/auth/signup — "Create account" on the sign-in screen.
//   { type: 'customer', shopId, email, password } joins an existing shop as a customer.
//   { type: 'shop', shopName, inviteCode, email, password } creates a new shop and its owner.
router.post('/signup', async (req, res) => {
  if (tooManySignups(req.ip)) return res.status(429).json({ error: 'Too many new accounts from here. Try again later.' });
  const { email, password, error } = accountFields(req.body);
  if (error) return res.status(400).json({ error });
  const taken = { error: 'An account with this email already exists. Sign in instead.' };

  if (req.body?.type === 'customer') {
    const { rows: [shop] } = await query('SELECT id, name FROM shops WHERE id = $1', [Number(req.body.shopId) || 0]);
    if (!shop) return res.status(400).json({ error: 'Choose a shop to join' });
    const passwordHash = await hashPassword(password);
    const user = await withTransaction(async (db) => {
      const u = await createUser(db, res, { shopId: shop.id, email, passwordHash, role: 'customer' });
      if (u) await db.query('INSERT INTO shop_customers (user_id, shop_id) VALUES ($1, $2)', [u.id, shop.id]);
      return u;
    });
    if (!user) return res.status(409).json(taken);
    return res.status(201).json(publicUser({ ...user, shop_name: shop.name }));
  }

  if (req.body?.type === 'shop') {
    const shopName = String(req.body.shopName || '').trim();
    if (!shopName || shopName.length > 100) return res.status(400).json({ error: 'Enter your shop name' });
    if (!inviteCodeOk(req.body.inviteCode)) return res.status(403).json({ error: 'That invite code is not valid' });
    const passwordHash = await hashPassword(password);
    // Shop and owner are saved together, so a taken email doesn't leave an empty shop behind.
    const user = await withTransaction(async (db) => {
      const { rows: [shop] } = await db.query('INSERT INTO shops (name) VALUES ($1) RETURNING id, name', [shopName]);
      const u = await createUser(db, res, { shopId: shop.id, email, passwordHash, role: 'owner' });
      if (!u) throw Object.assign(new Error(taken.error), { status: 409 });
      return { ...u, shop_name: shop.name };
    }).catch((err) => {
      if (err.status === 409) return null;
      throw err;
    });
    if (!user) return res.status(409).json(taken);
    return res.status(201).json(publicUser(user));
  }

  res.status(400).json({ error: 'Choose customer or shop' });
});

// POST /api/auth/login — signs in with email and password.
router.post('/login', async (req, res) => {
  if (tooManyFails(req.ip)) return res.status(429).json({ error: 'Too many failed sign-ins. Try again in 15 minutes.' });
  const email = normalizeEmail(req.body?.email);
  const password = String(req.body?.password || '');

  const { rows } = await query(
    `SELECT u.id, u.email, u.role, u.shop_id, u.password_hash, s.name AS shop_name
     FROM users u JOIN shops s ON s.id = u.shop_id WHERE lower(u.email) = $1`,
    [email],
  );
  const user = rows[0];
  const ok = user ? await verifyPassword(password, user.password_hash) : await burnPasswordCheck(password);
  if (!ok) {
    recordFail(req.ip);
    // Same message either way, so the form doesn't reveal which emails have accounts.
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  fails.delete(req.ip);
  // Tidy up: remove sessions that have expired.
  await query('DELETE FROM sessions WHERE expires_at < now()');
  await startSession(res, user.id);
  res.json(publicUser(user));
});

// POST /api/auth/logout — signs out this browser.
router.post('/logout', async (req, res) => {
  await endSession(req, res);
  res.status(204).end();
});

export default router;
