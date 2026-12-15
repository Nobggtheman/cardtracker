// One-off script (npm run db:backup): saves every table to a JSON file in
// server/backups, so you have a copy before upgrading the database.
// Photos are not included; they stay in server/uploads.
import 'dotenv/config';
import fs from 'node:fs/promises';
import { pool } from '../src/db.js';

const TABLES = ['shops', 'users', 'sessions', 'cards', 'price_history', 'alerts', 'push_subscriptions'];

try {
  const backup = { created_at: new Date().toISOString(), tables: {} };
  for (const table of TABLES) {
    // Skip tables that don't exist yet (e.g. users, before the first upgrade).
    const { rows: [{ exists }] } = await pool.query('SELECT to_regclass($1) IS NOT NULL AS exists', [table]);
    if (!exists) continue;
    // Session tokens are never backed up; restoring them would be pointless and unsafe.
    if (table === 'sessions') continue;
    backup.tables[table] = (await pool.query(`SELECT * FROM ${table} ORDER BY 1`)).rows;
  }
  const dir = new URL('../backups/', import.meta.url);
  await fs.mkdir(dir, { recursive: true });
  const file = new URL(`backup-${backup.created_at.replace(/[:.]/g, '-')}.json`, dir);
  await fs.writeFile(file, JSON.stringify(backup, null, 2));
  const counts = Object.entries(backup.tables).map(([t, rows]) => `${t}: ${rows.length}`).join(', ');
  console.log(`Backup saved to ${file.pathname.replace(/^\/([A-Za-z]:)/, '$1')}\n${counts}`);
} catch (err) {
  console.error('Backup failed:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
