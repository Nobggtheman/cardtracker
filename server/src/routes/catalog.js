// /api/catalog: the read-only card view for customers. It shows the cards of
// the shop the customer is currently on, with NO money information (no prices,
// price history, purchase cost or alerts) and nothing about where cards are kept.
import { Router } from 'express';
import { query } from '../db.js';
import { notifyShop } from '../push.js';

const router = Router();

// The only card columns a customer ever receives. Anything not listed here
// (prices, location, notes, alert settings...) never leaves the server.
const PUBLIC_COLUMNS = ['id', 'game', 'player', 'year', 'brand', 'set_name', 'card_number', 'parallel', 'serial_number', 'sport', 'grade', 'rarity', 'language', 'quantity', 'photo_path'];

// What customers can search. Location and notes are deliberately left out, so
// searching "box 12" can't reveal what's stored where.
const SEARCH_TEXT = `concat_ws(' ', player, year, brand, set_name, card_number, parallel, serial_number, sport, grade, rarity, language)`;

const SORTS = {
  newest: 'created_at DESC',
  player: 'lower(player) ASC, year DESC',
  year: 'year DESC NULLS LAST, lower(player) ASC',
};

// Cards a customer may see: the current shop's, and never personal-collection cards.
export const CUSTOMER_VISIBLE = 'shop_id = $1 AND NOT personal_collection';
// Boxes a customer may see: the current shop's, unless the shop hid them.
export const CUSTOMER_VISIBLE_PRODUCTS = 'shop_id = $1 AND visible';

// The only box columns a customer receives. Never `cost` (what the shop paid).
const PUBLIC_PRODUCT_COLUMNS = ['id', 'name', 'sport', 'year', 'brand', 'product_type', 'price', 'quantity', 'description', 'photo_path'];

// GET /api/catalog?q=&sort= — the current shop's cards for customers.
router.get('/', async (req, res) => {
  const params = [req.user.shop_id];
  const where = [CUSTOMER_VISIBLE];
  // Every word must match somewhere, like the shop's own search.
  // ?game=sports or ?game=pokemon shows only that kind.
  if (['sports', 'pokemon'].includes(req.query.game)) {
    params.push(req.query.game);
    where.push(`game = $${params.length}`);
  }
  for (const term of String(req.query.q || '').trim().split(/\s+/).filter(Boolean).slice(0, 10)) {
    params.push(`%${term}%`);
    where.push(`${SEARCH_TEXT} ILIKE $${params.length}`);
  }
  const { rows } = await query(
    `SELECT ${PUBLIC_COLUMNS.join(', ')} FROM cards
     WHERE ${where.join(' AND ')}
     ORDER BY ${SORTS[req.query.sort] || SORTS.newest}
     LIMIT 500`,
    params,
  );
  res.json(
    rows.map(({ photo_path, ...card }) => ({ ...card, photo_url: photo_path ? `/uploads/${photo_path}` : null })),
  );
});

// GET /api/catalog/boxes — the current shop's sealed boxes for customers:
// in-stock first, then sold out, newest first within each.
router.get('/boxes', async (req, res) => {
  const { rows } = await query(
    `SELECT ${PUBLIC_PRODUCT_COLUMNS.join(', ')} FROM products
     WHERE ${CUSTOMER_VISIBLE_PRODUCTS}
     ORDER BY (quantity > 0) DESC, created_at DESC
     LIMIT 500`,
    [req.user.shop_id],
  );
  res.json(
    rows.map(({ photo_path, ...box }) => ({ ...box, photo_url: photo_path ? `/uploads/${photo_path}` : null })),
  );
});

// ---- Breaks ----------------------------------------------------------------
// Customers see a break's teams, prices and which are taken, but never who
// holds another team. Their own teams are marked `mine`.

async function customerBreaks(req, breakId) {
  const params = [req.user.shop_id];
  let filter = `b.status IN ('open', 'closed')`;
  if (breakId) {
    params.push(breakId);
    filter += ` AND b.id = $2`;
  }
  const { rows: breaks } = await query(
    `SELECT b.id, b.title, b.sport, b.box_count, b.scheduled_at, b.description, b.status,
            p.name AS product_name, p.photo_path
     FROM breaks b LEFT JOIN products p ON p.id = b.product_id
     WHERE b.shop_id = $1 AND ${filter}
     ORDER BY b.scheduled_at ASC NULLS LAST, b.created_at DESC`,
    params,
  );
  if (!breaks.length) return [];
  const { rows: spots } = await query(
    `SELECT id, break_id, team, price, status <> 'open' AS taken, (customer_id = $2) AS mine, status = 'paid' AS paid
     FROM break_spots WHERE break_id = ANY($1) ORDER BY sort_order, id`,
    [breaks.map((b) => b.id), req.user.id],
  );
  return breaks.map(({ photo_path, ...b }) => {
    const own = spots.filter((s) => s.break_id === b.id);
    return {
      ...b,
      photo_url: photo_path ? `/uploads/${photo_path}` : null,
      spots: own.map(({ break_id, mine, paid, ...s }) => ({ ...s, mine: Boolean(mine), paid: Boolean(mine && paid) })),
    };
  });
}

// GET /api/catalog/breaks — the current shop's open and upcoming breaks.
router.get('/breaks', async (req, res) => {
  res.json(await customerBreaks(req));
});

// POST /api/catalog/breaks/:id/spots/:spotId/reserve — claim a team.
// Only works while the break is open and nobody holds the team; if two people
// tap at the same moment, exactly one gets it.
router.post('/breaks/:id/spots/:spotId/reserve', async (req, res) => {
  const { rows: [spot] } = await query(
    `UPDATE break_spots s SET status = 'reserved', customer_id = $3, reserved_at = now()
     FROM breaks b
     WHERE s.id = $1 AND s.break_id = $2 AND b.id = s.break_id
       AND b.shop_id = $4 AND b.status = 'open' AND s.status = 'open'
     RETURNING s.team, b.title`,
    [Number(req.params.spotId) || 0, Number(req.params.id) || 0, req.user.id, req.user.shop_id],
  );
  if (!spot) return res.status(409).json({ error: 'Sorry, that team is no longer available' });
  // Let the shop know (if they've turned on alerts).
  notifyShop(req.user.shop_id, {
    title: `${spot.team} reserved`,
    body: `${req.user.email} reserved ${spot.team} in ${spot.title}`,
    url: '/',
  }).catch((err) => console.error('Break notification failed:', err.message));
  const [brk] = await customerBreaks(req, Number(req.params.id));
  res.json(brk);
});

// POST /api/catalog/breaks/:id/spots/:spotId/cancel — give back your own team.
// Only while the break is open and before you've paid.
router.post('/breaks/:id/spots/:spotId/cancel', async (req, res) => {
  const { rowCount } = await query(
    `UPDATE break_spots s SET status = 'open', customer_id = NULL, reserved_at = NULL
     FROM breaks b
     WHERE s.id = $1 AND s.break_id = $2 AND b.id = s.break_id
       AND b.shop_id = $4 AND b.status = 'open' AND s.status = 'reserved' AND s.customer_id = $3`,
    [Number(req.params.spotId) || 0, Number(req.params.id) || 0, req.user.id, req.user.shop_id],
  );
  if (!rowCount) return res.status(409).json({ error: 'This team can’t be cancelled here. Ask the shop.' });
  const [brk] = await customerBreaks(req, Number(req.params.id));
  res.json(brk);
});

export default router;
