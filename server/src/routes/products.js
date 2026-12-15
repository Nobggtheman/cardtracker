// /api/products routes: the shop's sealed boxes. Shop accounts only; customers
// see boxes through /api/catalog/boxes, which leaves out cost and hidden boxes.
import { Router } from 'express';
import { query } from '../db.js';
import { removePhoto, upload, withPhotoUrl } from '../upload.js';

// The columns a form may set. Only these names are ever put into SQL.
const TEXT_FIELDS = ['name', 'sport', 'brand', 'product_type', 'description'];
const INT_FIELDS = ['year', 'quantity'];
const NUM_FIELDS = ['price', 'cost'];

// Form values arrive as strings; convert the ones present into column values.
function parseProduct(body) {
  const out = {};
  for (const k of TEXT_FIELDS) if (k in body) out[k] = String(body[k]).trim() || null;
  for (const k of INT_FIELDS) {
    if (k in body) {
      const n = parseInt(body[k], 10);
      out[k] = Number.isFinite(n) ? n : null;
    }
  }
  for (const k of NUM_FIELDS) {
    if (k in body) {
      const n = parseFloat(body[k]);
      out[k] = Number.isFinite(n) && n >= 0 ? n : null;
    }
  }
  if ('visible' in body) out.visible = String(body.visible) === 'true';
  // Stock can't be blank or negative.
  if ('quantity' in out && (out.quantity == null || out.quantity < 0)) out.quantity = 0;
  return out;
}

async function getProduct(id, shopId) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) return undefined;
  const { rows } = await query('SELECT * FROM products WHERE id = $1 AND shop_id = $2', [n, shopId]);
  return rows[0];
}

const router = Router();

// GET /api/products — every box the shop has, newest first.
router.get('/', async (req, res) => {
  const { rows } = await query('SELECT * FROM products WHERE shop_id = $1 ORDER BY created_at DESC', [req.user.shop_id]);
  res.json(rows.map(withPhotoUrl));
});

router.get('/:id', async (req, res) => {
  const product = await getProduct(req.params.id, req.user.shop_id);
  if (!product) return res.status(404).json({ error: 'Box not found' });
  res.json(withPhotoUrl(product));
});

// POST /api/products — add a box (multipart form with an optional "photo").
router.post('/', upload.single('photo'), async (req, res) => {
  const data = parseProduct(req.body);
  if (!data.name) {
    await removePhoto(req.file?.filename);
    return res.status(400).json({ error: 'Box name is required' });
  }
  if (req.file) data.photo_path = req.file.filename;
  data.shop_id = req.user.shop_id;
  const cols = Object.keys(data);
  const { rows } = await query(
    `INSERT INTO products (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    cols.map((c) => data[c]),
  );
  res.status(201).json(withPhotoUrl(rows[0]));
});

// PUT /api/products/:id — update a box. Only the fields sent change.
router.put('/:id', upload.single('photo'), async (req, res) => {
  const existing = await getProduct(req.params.id, req.user.shop_id);
  if (!existing) {
    await removePhoto(req.file?.filename);
    return res.status(404).json({ error: 'Box not found' });
  }
  const data = parseProduct(req.body);
  if ('name' in data && !data.name) {
    await removePhoto(req.file?.filename);
    return res.status(400).json({ error: 'Box name is required' });
  }
  if (req.file) data.photo_path = req.file.filename;
  const cols = Object.keys(data);
  const { rows } = await query(
    `UPDATE products SET ${cols.map((c, i) => `${c} = $${i + 3}, `).join('')}updated_at = now()
     WHERE id = $1 AND shop_id = $2 RETURNING *`,
    [existing.id, req.user.shop_id, ...cols.map((c) => data[c])],
  );
  if (req.file) await removePhoto(existing.photo_path);
  res.json(withPhotoUrl(rows[0]));
});

router.delete('/:id', async (req, res) => {
  const { rows } = await query('DELETE FROM products WHERE id = $1 AND shop_id = $2 RETURNING photo_path', [
    Number(req.params.id) || 0,
    req.user.shop_id,
  ]);
  if (!rows.length) return res.status(404).json({ error: 'Box not found' });
  await removePhoto(rows[0].photo_path);
  res.status(204).end();
});

export default router;
