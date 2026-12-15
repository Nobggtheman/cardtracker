// /api/breaks routes: the shop's pick-your-team breaks. Shop accounts only;
// customers reserve spots through /api/catalog/breaks.
import { Router } from 'express';
import { query, withTransaction } from '../db.js';

const STATUSES = ['open', 'closed', 'done', 'cancelled'];
const MAX_SPOTS = 100;

// Totals shown on each break in the list.
const SUMMARY = `
  b.*, p.name AS product_name,
  (SELECT COUNT(*)::int FROM break_spots s WHERE s.break_id = b.id) AS spot_count,
  (SELECT COUNT(*)::int FROM break_spots s WHERE s.break_id = b.id AND s.status <> 'open') AS taken_count,
  (SELECT COUNT(*)::int FROM break_spots s WHERE s.break_id = b.id AND s.status = 'paid') AS paid_count,
  (SELECT COALESCE(SUM(price), 0)::float FROM break_spots s WHERE s.break_id = b.id AND s.status = 'paid') AS paid_total,
  (SELECT COALESCE(SUM(price), 0)::float FROM break_spots s WHERE s.break_id = b.id) AS full_total`;

const text = (v, max = 500) => {
  const s = String(v ?? '').trim();
  return s ? s.slice(0, max) : null;
};
const money = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};
const date = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

async function getBreak(id, shopId, db = { query }) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) return undefined;
  const { rows } = await db.query(`SELECT ${SUMMARY} FROM breaks b LEFT JOIN products p ON p.id = b.product_id WHERE b.id = $1 AND b.shop_id = $2`, [n, shopId]);
  return rows[0];
}

// A break with every spot and who holds it.
async function breakWithSpots(id, shopId) {
  const brk = await getBreak(id, shopId);
  if (!brk) return undefined;
  const { rows: spots } = await query(
    `SELECT s.id, s.team, s.price, s.status, s.walk_in_name, s.reserved_at, s.paid_at, u.email AS customer_email
     FROM break_spots s LEFT JOIN users u ON u.id = s.customer_id
     WHERE s.break_id = $1 ORDER BY s.sort_order, s.id`,
    [brk.id],
  );
  return { ...brk, spots };
}

const router = Router();

// GET /api/breaks — every break, upcoming and open first.
router.get('/', async (req, res) => {
  const { rows } = await query(
    `SELECT ${SUMMARY} FROM breaks b LEFT JOIN products p ON p.id = b.product_id
     WHERE b.shop_id = $1
     ORDER BY (b.status IN ('open', 'closed')) DESC, b.scheduled_at DESC NULLS LAST, b.created_at DESC`,
    [req.user.shop_id],
  );
  res.json(rows);
});

router.get('/:id', async (req, res) => {
  const brk = await breakWithSpots(req.params.id, req.user.shop_id);
  if (!brk) return res.status(404).json({ error: 'Break not found' });
  res.json(brk);
});

// POST /api/breaks — create a break.
// Body: { title, sport, product_id, box_count, scheduled_at, description, spots: [{ team, price }] }
// The boxes come out of that box's stock straight away (and go back if the break is cancelled).
router.post('/', async (req, res) => {
  const b = req.body || {};
  const title = text(b.title, 150);
  if (!title) return res.status(400).json({ error: 'Give the break a title' });
  const scheduledAt = date(b.scheduled_at);
  if (scheduledAt === undefined) return res.status(400).json({ error: 'That date and time is not valid' });

  // Teams: trimmed, no blanks, no repeats (ignoring upper/lower case).
  const seen = new Set();
  const spots = [];
  for (const s of Array.isArray(b.spots) ? b.spots : []) {
    const team = text(s?.team, 80);
    if (!team || seen.has(team.toLowerCase())) continue;
    seen.add(team.toLowerCase());
    spots.push({ team, price: money(s.price) });
  }
  if (!spots.length) return res.status(400).json({ error: 'Add at least one team' });
  if (spots.length > MAX_SPOTS) return res.status(400).json({ error: `A break can have at most ${MAX_SPOTS} teams` });

  const productId = Number(b.product_id) || null;
  const boxCount = productId ? Math.max(1, parseInt(b.box_count, 10) || 1) : 0;

  const result = await withTransaction(async (db) => {
    if (productId) {
      // Lock the box row so two breaks can't both take the last box.
      const { rows: [product] } = await db.query(
        'SELECT id, name, quantity FROM products WHERE id = $1 AND shop_id = $2 FOR UPDATE',
        [productId, req.user.shop_id],
      );
      if (!product) return { error: 'That box was not found', status: 400 };
      if (product.quantity < boxCount) {
        return { error: `Only ${product.quantity} of "${product.name}" in stock`, status: 400 };
      }
      await db.query('UPDATE products SET quantity = quantity - $2, updated_at = now() WHERE id = $1', [productId, boxCount]);
    }
    const { rows: [brk] } = await db.query(
      `INSERT INTO breaks (shop_id, title, sport, product_id, box_count, scheduled_at, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [req.user.shop_id, title, text(b.sport, 50), productId, boxCount, scheduledAt, text(b.description, 4000)],
    );
    await db.query(
      `INSERT INTO break_spots (break_id, team, price, sort_order)
       SELECT $1, t.team, t.price, t.ord FROM unnest($2::text[], $3::numeric[]) WITH ORDINALITY AS t(team, price, ord)`,
      [brk.id, spots.map((s) => s.team), spots.map((s) => s.price)],
    );
    return { id: brk.id };
  });
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.status(201).json(await breakWithSpots(result.id, req.user.shop_id));
});

// PUT /api/breaks/:id — edit details or change status.
// Cancelling puts the boxes back into stock. A cancelled break can't be reopened.
router.put('/:id', async (req, res) => {
  const b = req.body || {};
  const result = await withTransaction(async (db) => {
    const n = Number(req.params.id) || 0;
    const { rows: [brk] } = await db.query('SELECT * FROM breaks WHERE id = $1 AND shop_id = $2 FOR UPDATE', [n, req.user.shop_id]);
    if (!brk) return { status: 404, error: 'Break not found' };
    const sets = {};
    if ('title' in b) {
      sets.title = text(b.title, 150);
      if (!sets.title) return { status: 400, error: 'Give the break a title' };
    }
    if ('description' in b) sets.description = text(b.description, 4000);
    if ('scheduled_at' in b) {
      sets.scheduled_at = date(b.scheduled_at);
      if (sets.scheduled_at === undefined) return { status: 400, error: 'That date and time is not valid' };
    }
    if ('status' in b && b.status !== brk.status) {
      if (!STATUSES.includes(b.status)) return { status: 400, error: 'Unknown status' };
      if (brk.status === 'cancelled') return { status: 400, error: 'This break was cancelled and can’t be reopened' };
      sets.status = b.status;
      if (b.status === 'cancelled' && brk.product_id && brk.box_count) {
        await db.query('UPDATE products SET quantity = quantity + $2, updated_at = now() WHERE id = $1', [brk.product_id, brk.box_count]);
      }
    }
    const cols = Object.keys(sets);
    if (cols.length) {
      await db.query(
        `UPDATE breaks SET ${cols.map((c, i) => `${c} = $${i + 2}, `).join('')}updated_at = now() WHERE id = $1`,
        [brk.id, ...cols.map((c) => sets[c])],
      );
    }
    return {};
  });
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(await breakWithSpots(req.params.id, req.user.shop_id));
});

// PUT /api/breaks/:id/spots/:spotId — change one team's spot.
// Body: { price } and/or { action: 'paid' | 'unpaid' | 'release' | 'walk_in', name }
router.put('/:id/spots/:spotId', async (req, res) => {
  const brk = await getBreak(req.params.id, req.user.shop_id);
  if (!brk) return res.status(404).json({ error: 'Break not found' });
  const spotId = Number(req.params.spotId) || 0;
  const { rows: [spot] } = await query('SELECT * FROM break_spots WHERE id = $1 AND break_id = $2', [spotId, brk.id]);
  if (!spot) return res.status(404).json({ error: 'Spot not found' });
  const b = req.body || {};

  if ('price' in b) await query('UPDATE break_spots SET price = $2 WHERE id = $1', [spot.id, money(b.price)]);

  switch (b.action) {
    case undefined:
      break;
    case 'paid':
      if (spot.status === 'open') return res.status(400).json({ error: 'Nobody holds this team yet' });
      await query(`UPDATE break_spots SET status = 'paid', paid_at = now() WHERE id = $1`, [spot.id]);
      break;
    case 'unpaid':
      if (spot.status === 'paid') await query(`UPDATE break_spots SET status = 'reserved', paid_at = NULL WHERE id = $1`, [spot.id]);
      break;
    case 'release':
      await query(
        `UPDATE break_spots SET status = 'open', customer_id = NULL, walk_in_name = NULL, reserved_at = NULL, paid_at = NULL WHERE id = $1`,
        [spot.id],
      );
      break;
    case 'walk_in': {
      // Someone in the shop takes the team. Only an open team can be given out.
      const name = text(b.name, 80);
      if (!name) return res.status(400).json({ error: 'Enter the buyer’s name' });
      const { rowCount } = await query(
        `UPDATE break_spots SET status = 'reserved', walk_in_name = $2, reserved_at = now() WHERE id = $1 AND status = 'open'`,
        [spot.id, name],
      );
      if (!rowCount) return res.status(409).json({ error: 'Someone already has this team' });
      break;
    }
    default:
      return res.status(400).json({ error: 'Unknown action' });
  }
  res.json(await breakWithSpots(brk.id, req.user.shop_id));
});

export default router;
