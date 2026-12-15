// /api/catalog: the read-only card view for customers. It shows the cards of
// the shop the customer is currently on, with NO money information (no prices,
// price history, purchase cost or alerts) and nothing about where cards are kept.
import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// The only card columns a customer ever receives. Anything not listed here
// (prices, location, notes, alert settings...) never leaves the server.
const PUBLIC_COLUMNS = ['id', 'player', 'year', 'brand', 'set_name', 'card_number', 'parallel', 'serial_number', 'sport', 'grade', 'quantity', 'photo_path'];

// What customers can search. Location and notes are deliberately left out, so
// searching "box 12" can't reveal what's stored where.
const SEARCH_TEXT = `concat_ws(' ', player, year, brand, set_name, card_number, parallel, serial_number, sport, grade)`;

const SORTS = {
  newest: 'created_at DESC',
  player: 'lower(player) ASC, year DESC',
  year: 'year DESC NULLS LAST, lower(player) ASC',
};

// Cards a customer may see: the current shop's, and never personal-collection cards.
export const CUSTOMER_VISIBLE = 'shop_id = $1 AND NOT personal_collection';

// GET /api/catalog?q=&sort= — the current shop's cards for customers.
router.get('/', async (req, res) => {
  const params = [req.user.shop_id];
  const where = [CUSTOMER_VISIBLE];
  // Every word must match somewhere, like the shop's own search.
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

export default router;
