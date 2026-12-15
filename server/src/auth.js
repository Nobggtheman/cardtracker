// Passwords, sessions and the middleware that decides who is signed in.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { query } from './db.js';

const scrypt = promisify(crypto.scrypt);

export const SESSION_COOKIE = 'ct_session';
const SESSION_DAYS = 30;
// Roles that work inside the shop (as opposed to customers, added later).
export const SHOP_ROLES = ['owner', 'staff'];

// Stored as "scrypt$<salt>$<hash>". scrypt is deliberately slow, which makes
// guessing passwords from a stolen database expensive.
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored).split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = await scrypt(password, Buffer.from(salt, 'base64'), expected.length);
  // Compares in constant time, so response timing doesn't leak how close a guess was.
  return crypto.timingSafeEqual(actual, expected);
}

// A hash of a throwaway password, checked against when the email doesn't
// exist so that unknown emails take as long to reject as wrong passwords.
const DUMMY_HASH = hashPassword(crypto.randomBytes(16).toString('hex'));
export async function burnPasswordCheck(password) {
  await verifyPassword(password, await DUMMY_HASH);
  return false;
}

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 10) return 'Password must be at least 10 characters';
  if (password.length > 200) return 'Password is too long';
  return null;
}

export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
export const isEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// Creates a session for a user and sets the cookie that carries it.
export async function startSession(res, userId, db = { query }) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3))`,
    [hashToken(token), userId, SESSION_DAYS],
  );
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true, // page scripts can't read it
    sameSite: 'lax', // not sent with requests other sites trigger, which blocks forged form posts
    // Only send over HTTPS once the app is hosted. Set COOKIE_SECURE=true in production.
    secure: process.env.COOKIE_SECURE === 'true',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export async function endSession(req, res) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) await query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

// Runs on every request: sets req.user when a valid session cookie is present.
export async function loadUser(req, res, next) {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return next();
  const { rows } = await query(
    `SELECT u.id, u.email, u.role, u.shop_id, s.name AS shop_name
     FROM sessions se
     JOIN users u ON u.id = se.user_id
     JOIN shops s ON s.id = u.shop_id
     WHERE se.token_hash = $1 AND se.expires_at > now()`,
    [hashToken(token)],
  );
  req.user = rows[0];
  next();
}

// Blocks the request unless someone signed in with one of the given roles.
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Please sign in' });
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Not allowed' });
  next();
};
export const requireShopUser = requireRole(...SHOP_ROLES);
