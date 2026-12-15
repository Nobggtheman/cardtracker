// Server entry point: sets up the Express app, mounts the API routes,
// starts listening and kicks off the scheduled price checks.
import 'dotenv/config'; // Loads server/.env into process.env; must come first.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { loadUser, requireRole, requireShopUser, SHOP_ROLES } from './auth.js';
import { query } from './db.js';
import { CLIENT_DIST, UPLOAD_DIR } from './paths.js';
import { startPriceScheduler } from './prices/checker.js';
import authRouter from './routes/auth.js';
import cardsRouter from './routes/cards.js';
import catalogRouter, { CUSTOMER_VISIBLE, CUSTOMER_VISIBLE_PRODUCTS } from './routes/catalog.js';
import productsRouter from './routes/products.js';
import breaksRouter from './routes/breaks.js';
import pricesRouter from './routes/prices.js';
import pushRouter from './routes/push.js';

// Make sure the folder for uploaded card photos exists.
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
// When hosted behind a proxy (most hosting services), set TRUST_PROXY=true so
// req.ip is the visitor's address rather than the proxy's.
app.set('trust proxy', process.env.TRUST_PROXY === 'true');
// Parse JSON request bodies into req.body.
app.use(express.json());
// Work out who is signed in (sets req.user) before any route runs.
app.use(loadUser);

// Uploaded photos, e.g. /uploads/1700000000-123.jpg. The shop that owns the
// card or box can load its photo; a customer on that shop can too, but only for
// cards and boxes customers are allowed to see (not personal collection or hidden boxes).
app.get('/uploads/:file', requireRole('owner', 'staff', 'customer'), async (req, res) => {
  const file = req.params.file;
  // Plain file names only, so a request can't reach outside the uploads folder.
  if (!/^[\w.-]+$/.test(file)) return res.status(404).end();
  const shop = SHOP_ROLES.includes(req.user.role);
  const { rowCount } = await query(
    `SELECT 1 FROM cards WHERE ${shop ? 'shop_id = $1' : CUSTOMER_VISIBLE} AND photo_path = $2
     UNION ALL
     SELECT 1 FROM products WHERE ${shop ? 'shop_id = $1' : CUSTOMER_VISIBLE_PRODUCTS} AND photo_path = $2
     UNION ALL
     -- The box shown on an open break, even if the box itself is hidden from the box list.
     SELECT 1 FROM breaks b JOIN products p ON p.id = b.product_id
     WHERE b.shop_id = $1 AND b.status IN ('open', 'closed') AND p.photo_path = $2`,
    [req.user.shop_id, file],
  );
  if (!rowCount) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=86400');
  // A missing file is a plain 404, without the server's folder path in the reply.
  res.sendFile(path.join(UPLOAD_DIR, file), (err) => err && !res.headersSent && res.status(404).end());
});

// API routes. Everything except sign-in needs a signed-in shop account.
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRouter);
app.use('/api/cards', requireShopUser, cardsRouter);
app.use('/api/products', requireShopUser, productsRouter);
app.use('/api/breaks', requireShopUser, breaksRouter);
app.use('/api/catalog', requireRole('customer'), catalogRouter);
app.use('/api/push', requireShopUser, pushRouter);
app.use('/api', requireShopUser, pricesRouter); // /api/prices/check and /api/alerts
// Any other /api path is a JSON 404, rather than falling through to the React app below.
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// In production, serve the built React app.
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  // Send index.html for any other GET so client-side URLs load the app.
  app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(CLIENT_DIST, 'index.html')) : next()));
}

// Error handler. Express 5 forwards errors thrown in async route handlers here.
app.use((err, req, res, next) => {
  // Upload problems, e.g. the photo is over the size limit.
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.message });
  // Malformed request, e.g. broken JSON: a 400, not a server error.
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request' });
  // Database unreachable (ECONNREFUSED), wrong password (28P01) or database doesn't exist (3D000).
  if (err.code === 'ECONNREFUSED' || err.code === '28P01' || err.code === '3D000') {
    console.error('Database error:', err.code, err.message);
    return res.status(503).json({ error: 'Cannot reach the database. Check DATABASE_URL in server/.env and that PostgreSQL is running.' });
  }
  console.error(err);
  res.status(500).json({ error: err.message || 'Server error' });
});

const port = Number(process.env.PORT || 3001);
app.listen(port, () => {
  console.log(`CardTracker API listening on http://localhost:${port}`);
  startPriceScheduler();
});
